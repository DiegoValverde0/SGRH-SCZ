-- Inicialización de base de datos de pruebas y extensión pgcrypto
SELECT 'CREATE DATABASE sgrh_scz_test'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'sgrh_scz_test')\gexec

CREATE EXTENSION IF NOT EXISTS pgcrypto;

\connect sgrh_scz_test
CREATE EXTENSION IF NOT EXISTS pgcrypto;
