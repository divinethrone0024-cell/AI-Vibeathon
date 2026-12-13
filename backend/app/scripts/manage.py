"""Create users from the command line (there is no public sign-up).

    python -m app.scripts.manage seed-demo
    python -m app.scripts.manage create-user --email a@b.com --name "A B" \\
        --role operator --org-id ORG-2026-001 --org-name "Police Operations"

The password is prompted (never put it on the command line / in shell history).
Re-running only creates what is missing; existing users are left untouched.
"""
import argparse
import getpass
import sys
import uuid

from sqlalchemy import select

from app.core.security import check_password_strength, hash_password
from app.database.connection import SessionLocal
from app.database.models import ROLES, User

# Same accounts as the frontend demo list (frontend/src/auth/auth.ts), WITHOUT its password.
DEMO_ACCOUNTS = [
    ("USR-001", "superadmin@nexus.com", "Super Admin", "super_admin", None, None),
    ("USR-002", "admin@police.com", "Organization Admin", "organization_admin", "ORG-2026-001", "Police Operations"),
    ("USR-003", "operator@police.com", "Operator", "operator", "ORG-2026-001", "Police Operations"),
    ("USR-004", "analyst@police.com", "Security Manager", "analyst", "ORG-2026-001", "Police Operations"),
    ("USR-005", "viewer@police.com", "Viewer", "viewer", "ORG-2026-001", "Police Operations"),
]


def _ask_password() -> str:
    password = getpass.getpass("Password: ")
    if password != getpass.getpass("Repeat password: "):
        sys.exit("Passwords do not match")
    try:
        check_password_strength(password)
    except ValueError as exc:
        sys.exit(str(exc))
    return password


def _add_user(db, *, user_id, email, name, role, org_id, org_name, password_hash) -> bool:
    email = email.strip().lower()
    if db.scalar(select(User).where(User.email == email)):
        print(f"  exists   {email}")
        return False
    db.add(
        User(
            id=user_id,
            email=email,
            name=name,
            role=role,
            organization_id=org_id.upper() if org_id else None,
            organization_name=org_name,
            password_hash=password_hash,
        )
    )
    db.commit()
    print(f"  created  {email} ({role})")
    return True


def seed_demo(_: argparse.Namespace) -> None:
    password_hash = hash_password(_ask_password())
    with SessionLocal() as db:
        for user_id, email, name, role, org_id, org_name in DEMO_ACCOUNTS:
            _add_user(db, user_id=user_id, email=email, name=name, role=role,
                      org_id=org_id, org_name=org_name, password_hash=password_hash)


def create_user(args: argparse.Namespace) -> None:
    if args.role == "super_admin" and args.org_id:
        sys.exit("super_admin must not have --org-id")
    if args.role != "super_admin" and not (args.org_id and args.org_name):
        sys.exit("--org-id and --org-name are required for organization roles")
    password_hash = hash_password(_ask_password())
    with SessionLocal() as db:
        _add_user(db, user_id=f"USR-{uuid.uuid4().hex[:8].upper()}", email=args.email,
                  name=args.name, role=args.role, org_id=args.org_id, org_name=args.org_name,
                  password_hash=password_hash)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("seed-demo", help="create the 5 demo accounts").set_defaults(func=seed_demo)
    cu = sub.add_parser("create-user", help="create one user")
    cu.add_argument("--email", required=True)
    cu.add_argument("--name", required=True)
    cu.add_argument("--role", required=True, choices=ROLES)
    cu.add_argument("--org-id")
    cu.add_argument("--org-name")
    cu.set_defaults(func=create_user)
    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
