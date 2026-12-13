"""Confere objetos ativos do snapshot sem emitir nome, conteúdo ou identificador."""
import hashlib
import pathlib
import sys

root = pathlib.Path(sys.argv[1]).resolve()
media = root / "media"
for line in (root / "objects.tsv").read_text().splitlines():
    key, digest = line.split("\t")
    path = (media / key).resolve()
    if not path.is_relative_to(media) or not path.is_file():
        raise SystemExit("Objeto ativo ausente no snapshot")
    with path.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
            raise SystemExit("Hash do objeto restaurado divergente")
