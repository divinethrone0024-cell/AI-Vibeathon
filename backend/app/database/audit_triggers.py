"""PostgreSQL trigger that makes audit_logs append-only (no UPDATE / DELETE, even for the app)."""

CREATE_APPEND_ONLY = [
    """
    CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger AS $$
    BEGIN
        RAISE EXCEPTION 'audit_logs is append-only';
    END;
    $$ LANGUAGE plpgsql
    """,
    """
    CREATE TRIGGER audit_logs_no_change
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only()
    """,
]

DROP_APPEND_ONLY = [
    "DROP TRIGGER IF EXISTS audit_logs_no_change ON audit_logs",
    "DROP FUNCTION IF EXISTS audit_logs_append_only()",
]
