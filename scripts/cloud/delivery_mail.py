"""Remetente isolado. A senha descartável permanece fora das respostas e dos logs do painel."""
import os
import smtplib
import ssl
from email.message import EmailMessage


def confirmation_message(address, token, number, labels, sender, origin):
    message = EmailMessage()
    message["From"] = sender
    message["To"] = address
    message["Subject"] = f"Vivace · Confirme sua entrega {number}"
    message.set_content(
        "Confira as peças recebidas: " + ", ".join(labels) +
        "\n\nAbra este link pessoal em até 30 minutos, após receber as peças. "
        "Não encaminhe o link ao entregador ou à loja.\n" +
        origin + "/confirmar-entrega#" + token
    )
    return message


def send_one(conn, smtp, sender, origin):
    with conn, conn.cursor() as cur:
        cur.execute("select * from private.delivery_next_email()")
        row = cur.fetchone()
        if not row:
            return False
        message = confirmation_message(*row, sender, origin)
        if smtp.send_message(message):
            raise RuntimeError("Remetente não confirmou a aceitação")
    return True


def main():
    import psycopg2
    origin = os.environ["APP_ORIGIN"]
    if not origin.startswith("https://") or os.environ["VIVACE_ENV"] not in ("staging", "production"):
        raise ValueError("Ambiente hospedado inválido")
    with smtplib.SMTP_SSL(os.environ["SMTP_HOST"], int(os.getenv("SMTP_PORT", "465")),
                          timeout=10, context=ssl.create_default_context()) as smtp:
        smtp.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
        conn = psycopg2.connect(connect_timeout=10, application_name="vivace_delivery_mail")
        try:
            for _ in range(100):
                if not send_one(conn, smtp, os.environ["SMTP_FROM"], origin):
                    break
        finally:
            conn.close()


if __name__ == "__main__":
    try:
        main()
    except Exception:
        raise SystemExit("Remessa de confirmações interrompida. Verifique a fila e o canal.")
