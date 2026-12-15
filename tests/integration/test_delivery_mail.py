import pathlib
import secrets
import smtplib
import sys
import unittest
from unittest.mock import MagicMock

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "scripts" / "cloud"))
from delivery_mail import send_one


class DeliveryMailTest(unittest.TestCase):
    def setUp(self):
        self.conn = MagicMock()
        self.cursor = self.conn.cursor.return_value.__enter__.return_value
        self.token = secrets.token_hex(32)
        self.cursor.fetchone.return_value = ("cliente@example.invalid", self.token, 10, ["ANEL-1"])
        self.smtp = MagicMock()
        self.smtp.send_message.return_value = {}

    def send(self):
        return send_one(self.conn, self.smtp, "loja@example.invalid", "https://teste.invalid")

    def test_apenas_o_cliente_recebe_as_pecas_e_o_link(self):
        self.assertTrue(self.send())
        msg = self.smtp.send_message.call_args.args[0]
        self.assertEqual(str(msg["To"]), "cliente@example.invalid")
        self.assertIsNone(msg["Cc"])
        self.assertIsNone(msg["Bcc"])
        self.assertTrue("ANEL-1" in msg.get_content())
        self.assertTrue("/confirmar-entrega#" + self.token in msg.get_content())
        self.conn.__exit__.assert_called_once_with(None, None, None)

    def test_falha_smtp_aborta_emissao_do_link(self):
        self.smtp.send_message.side_effect = smtplib.SMTPException("indisponível")
        with self.assertRaises(smtplib.SMTPException):
            self.send()
        self.assertIs(self.conn.__exit__.call_args.args[0], smtplib.SMTPException)

    def test_fila_vazia_nao_envia_mensagem(self):
        self.cursor.fetchone.return_value = None
        self.assertFalse(self.send())
        self.smtp.send_message.assert_not_called()


if __name__ == "__main__":
    unittest.main()
