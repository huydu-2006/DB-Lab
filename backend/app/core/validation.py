"""Field types shared by the request models."""

from typing import Annotated

from pydantic import Field

# 8 to 15 digits, optional leading +, single space/dot/dash separators.
# Empty means "no number". Keep in step with PHONE_RE in frontend/src/lib/auth.ts.
PhoneStr = Annotated[str, Field(max_length=20, pattern=r"^(\+?[0-9]([ .-]?[0-9]){7,14})?$")]
