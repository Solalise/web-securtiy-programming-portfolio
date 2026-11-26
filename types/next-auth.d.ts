import type { DefaultSession } from "next-auth";
import type { AccountRole, AccountType } from "@/lib/account-identity";

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & {
      id: string;
      role: AccountRole;
      accountType?: AccountType;
    };
  }

  interface User {
    sessionVersion?: number;
    role: AccountRole;
    accountType?: AccountType;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    sessionVersion?: number;
    id: string;
    role: AccountRole;
    accountType?: AccountType;
  }
}
