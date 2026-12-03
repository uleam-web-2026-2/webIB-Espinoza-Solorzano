"""Ejecutar desde Windows con PostgreSQL en PATH y psycopg2 instalado."""
import importlib.util
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile


def main():
    if importlib.util.find_spec("psycopg2") is None:
        raise SystemExit("Instala psycopg2-binary en el entorno de pruebas.")
    raiz = Path(__file__).resolve().parents[2]
    with tempfile.TemporaryDirectory(prefix="tutorhub-pruebas-") as temporal:
        carpeta = Path(temporal)
        datos = carpeta / "datos"
        with socket.socket() as candidato:
            candidato.bind(("127.0.0.1", 0))
            puerto = str(candidato.getsockname()[1])
        entorno = dict(os.environ, PGHOST="127.0.0.1", PGPORT=puerto,
                       PGDATABASE="postgres", PGUSER="postgres",
                       PGPASSWORD=secrets.token_urlsafe(32))

        def ejecutar(*args):
            subprocess.run(args, cwd=raiz, env=entorno, check=True)

        clave = carpeta / "clave"
        clave.write_text(entorno["PGPASSWORD"] + "\n", encoding="ascii")
        ejecutar("initdb", "-D", datos, "-U", "postgres", "-A", "scram-sha-256",
                 "--pwfile", clave, "--no-locale", "-E", "UTF8")
        clave.unlink()
        ejecutar("pg_ctl", "-D", datos, "-l", carpeta / "postgres.log",
                 "-o", f"-h 127.0.0.1 -p {puerto}", "-w", "start")
        try:
            ejecutar("createdb", "tutorhub_22_pruebas")
            entorno["PGDATABASE"] = "tutorhub_22_pruebas"
            for archivo in ("tests/fase22/base_local.sql", "docs/hito3/esquema.sql"):
                ejecutar("psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-f", archivo)
            ejecutar(sys.executable, "tests/fase22/postgres.py")
        finally:
            ejecutar("pg_ctl", "-D", datos, "-m", "fast", "-w", "stop")
    print("Permisos y concurrencia verificados en PostgreSQL local.")


if __name__ == "__main__":
    main()
