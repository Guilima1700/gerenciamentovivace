"""Arquivamento e expurgo de evidências de OS com releitura e confirmação transacional."""
import hashlib
import json
import os
import sys


def absent(error):
    return getattr(error, "response", {}).get("ResponseMetadata", {}).get("HTTPStatusCode") == 404 or getattr(error, "response", {}).get("Error", {}).get("Code") in ("404", "NoSuchKey", "NotFound")


def read_object(storage, bucket, key):
    try:
        body = storage.get_object(Bucket=bucket, Key=key)["Body"]
    except Exception as error:
        if absent(error):
            return None
        raise
    try:
        return body.read(4194305)
    finally:
        body.close()


def archive_one(conn, storage, bucket):
    with conn, conn.cursor() as cur:
        cur.execute("select * from private.next_service_archive()")
        row = cur.fetchone()
        if not row:
            return False
        eid, key, mime, digest, content = row
        stored = read_object(storage, bucket, key)
        if stored is None:
            storage.put_object(Bucket=bucket, Key=key, ContentType=mime, Body=bytes(content))
            stored = read_object(storage, bucket, key)
        if stored is None or hashlib.sha256(stored).hexdigest() != digest:
            raise ValueError("Integridade da cópia de evidência divergente")
        cur.execute("select private.confirm_service_archive(%s,%s)", (eid, digest))
    return True


def purge_one(conn, storage, bucket):
    with conn, conn.cursor() as cur:
        cur.execute("select * from private.next_service_purge()")
        row = cur.fetchone()
        if not row:
            return False
        eid, key, archived = row
        recovery = read_object(storage, bucket, key) if archived else None
        cur.execute("select private.stage_service_purge(%s,%s)", (eid, recovery))
    # O commit anterior torna a cópia de recuperação durável inclusive se o processo cair.
    with conn, conn.cursor() as cur:
        cur.execute("select private.lock_service_delete(%s)", (eid,))
        key = cur.fetchone()[0]
        if key is None:
            return True
        storage.delete_object(Bucket=bucket, Key=key)
        try:
            storage.head_object(Bucket=bucket, Key=key)
        except Exception as error:
            if not absent(error):
                raise
        else:
            raise ValueError("Objeto ainda existe após a exclusão")
        cur.execute("select private.confirm_service_purge(%s)", (eid,))
    return True


if __name__ == "__main__":
    import boto3
    import psycopg2
    from botocore.config import Config
    mode = sys.argv[1]
    stage = os.environ["VIVACE_ENV"]
    bucket = os.environ["MEDIA_BUCKET"]
    if mode not in ("arquivar", "expurgar") or stage not in ("staging", "production") or bucket != "vivace-" + stage + "-privado":
        raise SystemExit("Ambiente inválido")
    storage = boto3.client("s3", endpoint_url=os.environ["MEDIA_ENDPOINT"], region_name="auto",
                           config=Config(read_timeout=15,connect_timeout=5,retries={"total_max_attempts":3}))
    # A precondição também funciona em versões do botocore que não expõem IfNoneMatch como argumento.
    storage.meta.events.register("before-sign.s3.PutObject", lambda request, **kw: request.headers.__setitem__("If-None-Match","*"))
    conn = psycopg2.connect(connect_timeout=10, application_name="vivace_service_media")
    try:
        count = 0
        task = archive_one if mode == "arquivar" else purge_one
        while count < 2000 and task(conn, storage, bucket):
            count += 1
        print(json.dumps({"event":mode, "objetos":count}))
        if count == 2000:
            raise SystemExit("Lote atingiu o limite. Conferir fila e repetir.")
    finally:
        conn.close()
