"""Runner Linux da empresa, acesso de coluna ao catálogo e acesso ao bucket do ambiente."""
import base64
import hashlib
import os



def archive_one(conn, storage, bucket):
    with conn, conn.cursor() as cur:
        cur.execute("select * from private.next_catalog_photo()")
        row = cur.fetchone()
        if not row:
            return False
        kind, source, encoded = row
        content = base64.b64decode(encoded, validate=True)
        digest = hashlib.sha256(content).hexdigest()
        key = "catalogo/" + digest + ".jpg"
        storage.put_object(Bucket=bucket, Key=key, Body=content, ContentType="image/jpeg")
        body = storage.get_object(Bucket=bucket, Key=key)["Body"]
        try:
            if hashlib.sha256(body.read(250001)).hexdigest() != digest:
                raise ValueError("Falha na verificação do objeto")
        finally:
            body.close()
        cur.execute("select private.confirm_catalog_photo(%s,%s,%s)", (kind, source, digest))
    return True


if __name__ == "__main__":
    import json
    import boto3
    import psycopg2
    from botocore.config import Config
    stage = os.environ["VIVACE_ENV"]
    bucket = os.environ["MEDIA_BUCKET"]
    if stage not in ("staging", "production") or bucket != "vivace-" + stage + "-privado":
        raise SystemExit("Bucket incompatível com o ambiente")
    storage = boto3.client("s3", endpoint_url=os.environ["MEDIA_ENDPOINT"], region_name="auto",
                           config=Config(read_timeout=12,connect_timeout=5,retries={"total_max_attempts":2}))
    conn = psycopg2.connect(connect_timeout=10, application_name="vivace_archive")
    try:
        count = 0
        while count < 500 and archive_one(conn, storage, bucket):
            count += 1
        print(json.dumps({"event":"catalog_archive","count":count}))
    finally:
        conn.close()
