import base64
import hashlib
import io
import pathlib
import sys
import unittest
from unittest.mock import MagicMock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "scripts" / "cloud"))
from archive_catalog import archive_one


class ArchiveTest(unittest.TestCase):
    def setUp(self):
        self.conn = MagicMock()
        self.cur = self.conn.cursor.return_value.__enter__.return_value
        self.content = bytes([255, 216, 255, 217])
        self.cur.fetchone.return_value = ("unidade", "id-ficticio", base64.b64encode(self.content))
        self.s3 = MagicMock()

    def test_releitura_verificada_antes_do_commit(self):
        self.s3.get_object.return_value = {"Body": io.BytesIO(self.content)}
        self.assertTrue(archive_one(self.conn, self.s3, "local"))
        digest = hashlib.sha256(self.content).hexdigest()
        self.cur.execute.assert_called_with("select private.confirm_catalog_photo(%s,%s,%s)", ("unidade", "id-ficticio", digest))
        self.conn.__exit__.assert_called_with(None, None, None)

    def test_falha_da_copia_preserva_origem(self):
        self.s3.get_object.return_value = {"Body": io.BytesIO(b"corrompida")}
        with self.assertRaises(ValueError):
            archive_one(self.conn, self.s3, "local")
        self.assertEqual(self.cur.execute.call_count, 1)
        self.assertIs(self.conn.__exit__.call_args.args[0], ValueError)


if __name__ == "__main__":
    unittest.main()
