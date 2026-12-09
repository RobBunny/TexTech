import argparse
import asyncio
from datetime import datetime, timezone
from getpass import getpass
import re

from pydantic import EmailStr, TypeAdapter, ValidationError
from pwdlib import PasswordHash
from pymongo.errors import DuplicateKeyError

from database import client, users_collection


async def provision(role: str) -> None:
    try:
        email = str(TypeAdapter(EmailStr).validate_python(input("Authorized account email: ").strip())).lower()
    except ValidationError as error:
        raise SystemExit(f"Invalid email address: {error}") from error
    full_name = input("Full name: ").strip()
    organization = input("Organisation: ").strip()
    phone = re.sub(r"[\s().-]", "", input("Phone number: ").strip())
    password = getpass("Initial password (at least 8 characters): ")
    if len(full_name) < 2 or len(organization) < 2 or not 6 <= len(phone) <= 20 or not 8 <= len(password) <= 128:
        raise SystemExit("Name, organisation, phone, or password does not meet minimum length requirements.")

    try:
        await client.admin.command("ping")
        await users_collection.create_index("work_email", unique=True)
        await users_collection.create_index("phone", unique=True)
        await users_collection.insert_one(
            {
                "full_name": full_name,
                "work_email": email,
                "phone": phone,
                "organization": organization,
                "account_type": role,
                "password_hash": PasswordHash.recommended().hash(password),
                "email_verified": True,
                "approval_status": "approved",
                "created_at": datetime.now(timezone.utc).replace(tzinfo=None),
                "created_by": "authorized_provisioning_cli",
            }
        )
    except DuplicateKeyError as error:
        raise SystemExit("An account with that email or phone already exists.") from error
    finally:
        await client.close()
    print(f"Provisioned {role} account for {email}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Create a privileged TexTech account from an authorized server console.")
    parser.add_argument("role", choices=("administrator", "authority"))
    arguments = parser.parse_args()
    asyncio.run(provision(arguments.role))
