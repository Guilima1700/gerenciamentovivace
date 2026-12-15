"""Exercita a RPC e o remetente exclusivamente com uma venda criada pelo cenário local."""
import json
import pathlib
import re
import smtplib
import subprocess
import sys
import uuid

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "scripts" / "cloud"))
from delivery_mail import confirmation_message


def run():
    task, ref, order, manager, session, origin = sys.argv[1:]
    if not re.fullmatch(r"TEST-LOG-[a-f0-9]{8}", ref) or origin not in (
        "http://127.0.0.1:3049", "http://127.0.0.1:3051"
    ):
        raise ValueError("Destino fora do laboratório")
    for value in (order, manager, session):
        uuid.UUID(value)
    subprocess.run(["node", "--input-type=module", "-e",
                    "import {localDocker} from './scripts/local-docker.mjs';localDocker()"], check=True)
    address = ref.lower() + "@example.invalid"
    sql = """
        begin;
        select email_enabled as original from private.delivery_policy for update \\gset
        update private.delivery_policy set email_enabled=true;
        select id as oid,version from private.deliveries where id=:'order'
          and sale=:'ref' and customer='Cliente '||:'ref' \\gset
    """
    if task == "approve":
        sql += """
            select set_config('request.jwt.claims',jsonb_build_object('sub',:'manager',
              'session_id',:'session','aal','aal1')::text,true) as ignored \\gset
            select public.delivery_command('aprovar',:'oid',:version,gen_random_uuid(),
              jsonb_build_object('email',:'address','nota','Venda de teste conferida')) as approved \\gset
        """
    elif task == "send":
        sql += """
            create temporary table mail on commit drop as select * from private.delivery_next_email();
            select 1 / count(*) as checked from mail where destination=:'address'
              and number=(select number from private.deliveries where id=:'oid') \\gset
            select row_to_json(mail) from mail;
        """
    else:
        raise ValueError("Ação inválida")
    sql += "update private.delivery_policy set email_enabled=:'original'; commit;"
    result = subprocess.run([
        "docker", "compose", "-f", "compose.yaml", "-p", "vivace-fundacao", "--env-file", ".local/stack.env",
        "exec", "-T", "db", "psql", "-XAtq", "-U", "postgres", "-v", "ON_ERROR_STOP=1",
        "-v", "order="+order, "-v", "ref="+ref, "-v", "manager="+manager,
        "-v", "session="+session, "-v", "address="+address,
    ], input=sql, text=True, capture_output=True, check=True)
    if task == "send":
        row = json.loads(result.stdout)
        message = confirmation_message(row["destination"], row["token"], row["number"],
                                       row["labels"], "loja@example.invalid", origin)
        with smtplib.SMTP("127.0.0.1", 56425, timeout=10) as smtp:
            smtp.send_message(message)


if __name__ == "__main__":
    try:
        run()
    except Exception:
        raise SystemExit("Falha na preparação do e-mail de teste no laboratório.")
