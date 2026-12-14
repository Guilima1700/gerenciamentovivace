import hashlib
import io
import pathlib
import sys
import unittest
from unittest.mock import MagicMock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "scripts" / "cloud"))
from service_media import archive_one, purge_one


class Missing(Exception):
    response = {"ResponseMetadata":{"HTTPStatusCode":404}}


class MediaTest(unittest.TestCase):
    def setUp(self):
        self.conn = MagicMock()
        self.cur = self.conn.cursor.return_value.__enter__.return_value
        self.s3 = MagicMock()
        self.content = b"conteudo-ficticio"
        self.row = ("id","os/teste/arquivo","image/webp",hashlib.sha256(self.content).hexdigest(),self.content)

    def test_upload_falha_sem_confirmar(self):
        self.cur.fetchone.return_value = self.row
        self.s3.get_object.side_effect = Missing()
        self.s3.put_object.side_effect = TimeoutError()
        with self.assertRaises(TimeoutError):
            archive_one(self.conn,self.s3,"local")
        self.assertEqual(self.cur.execute.call_count,1)

    def test_retentativa_confere_objeto_existente_sem_substituir(self):
        self.cur.fetchone.return_value = self.row
        self.s3.get_object.return_value = {"Body":io.BytesIO(self.content)}
        self.assertTrue(archive_one(self.conn,self.s3,"local"))
        self.s3.put_object.assert_not_called()
        self.cur.execute.assert_called_with("select private.confirm_service_archive(%s,%s)",("id",self.row[3]))

    def test_hash_incorreto_preserva_origem(self):
        self.cur.fetchone.return_value = self.row
        self.s3.get_object.return_value = {"Body":io.BytesIO(b"divergente")}
        with self.assertRaises(ValueError):
            archive_one(self.conn,self.s3,"local")
        self.s3.put_object.assert_not_called()
        self.assertEqual(self.cur.execute.call_count,1)

    def test_bloqueio_novo_interrompe_expurgo(self):
        self.cur.fetchone.side_effect = [("id","obj",True),(None,)]
        self.s3.get_object.return_value = {"Body":io.BytesIO(self.content)}
        self.assertTrue(purge_one(self.conn,self.s3,"local"))
        self.s3.delete_object.assert_not_called()

    def test_falha_no_delete_mantem_copia_de_recuperacao(self):
        self.cur.fetchone.side_effect = [("id","obj",True),("obj",)]
        self.s3.get_object.return_value = {"Body":io.BytesIO(self.content)}
        self.s3.delete_object.side_effect = TimeoutError()
        with self.assertRaises(TimeoutError):
            purge_one(self.conn,self.s3,"local")
        self.assertEqual(self.conn.__exit__.call_args_list[0].args,(None,None,None))
        self.cur.execute.assert_called_with("select private.lock_service_delete(%s)",("id",))

    def test_confirma_so_depois_do_404(self):
        self.cur.fetchone.side_effect = [("id","obj",False),("obj",)]
        self.s3.head_object.side_effect = Missing()
        self.assertTrue(purge_one(self.conn,self.s3,"local"))
        self.cur.execute.assert_called_with("select private.confirm_service_purge(%s)",("id",))


if __name__ == "__main__":
    unittest.main()
