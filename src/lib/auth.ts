// src/lib/auth.ts
import { AuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { TypeORMAdapter } from "@auth/typeorm-adapter";
import { getDb } from "@/lib/db";
import { User } from "@/lib/db/models";
import { isSuperAdmin } from "@/lib/superAdmin";
import { callerAddress, createLoginThrottle } from "dsp-shared/loginThrottle";

// WRONG PASSWORDS ARE COUNTED by the one rule of all three apps (dsp-shared/loginThrottle): a ticket or an address with too many wrong tries in 15 minutes is refused without even checking the password (so guessing cannot go on, and a refused try costs no bcrypt work).
const throttle = createLoginThrottle();
// A real bcrypt hash of a password nobody has. I check an unknown ticket against it so that "no such ticket" and "wrong password" take the same time (no way to find which tickets exist by timing).
const DUMMY_HASH = "$2a$10$bq9clt5D.7cD33rZO9FHR.c/rWo2N.qLkHqDl5zWqJRbpfLj9fwmS";

/**
 * Async function that builds AuthOptions matching the TypeORM connection states.
 * It connects directly to the globally cached DataSource factory, so there are no pool leaks.
 */
export async function getAuthOptions(): Promise<AuthOptions> {
  // Step 1: I retrieve the central runtime DataSource connection pool matrix.
  const dataSource = await getDb();

  // Step 2: I build and return the NextAuth configuration block.
  return {
    // I inject the modern TypeORM adapter only if the connection pool is fully initialized.
    adapter: dataSource.isInitialized
      ? (TypeORMAdapter(dataSource as any) as any)
      : undefined,

    // 24 hours, then the person signs in again. A token used to live for the library default of 30 days, so a person whose account was withdrawn or whose password was found out stayed signed in for a month.
    session: { strategy: "jwt", maxAge: 24 * 60 * 60 },
    pages: { signIn: "/login" },

    providers: [
      CredentialsProvider({
        name: "Credentials",
        credentials: {
          ticketNo: { label: "Ticket Number", type: "text" },
          password: { label: "SAIL Personal No.", type: "password" },
        },
        async authorize(credentials, req) {
          if (!dataSource || !dataSource.isInitialized) {
            console.error(
              "❌ Auth failed: TypeORM DataSource is not initialized or available",
            );
            return null;
          }

          if (!credentials?.ticketNo || !credentials.password) return null;
          // I trim the ticket number: a stray space (typed, or added by autofill) must not make a correct ticket number "unknown".
          const ticketNo = credentials.ticketNo.trim();
          if (!ticketNo || ticketNo.length > 32 || credentials.password.length > 128) return null;
          const ip = callerAddress(req?.headers);
          if (throttle.blocked(ticketNo, ip)) return null;
          const wrong = () => { throttle.fail(ticketNo, ip); return null; };

          try {
            // I target the strictly typed TypeORM user entity repository matching the active model layer.
            const userRepository = dataSource.getRepository<User>("User");
            const user = await userRepository.findOne({
              where: { ticketNo },
            });

            if (!user || !user.password) {
              await bcrypt.compare(credentials.password, DUMMY_HASH); // I do the same work as for a real ticket
              return wrong();
            }

            const isValid = await bcrypt.compare(
              credentials.password,
              user.password,
            );
            if (!isValid) return wrong();
            throttle.succeed(ticketNo, ip);

            // I return the matching application payload parameters.
            return {
              id: user.id,
              name: user.name,
              email: user.email,
              image: user.image,
              role: user.role,
              ticketNo: user.ticketNo, // I pass the database ticketNo attribute through the login token.
            };
          } catch (error) {
            console.error(
              "❌ Exception captured during Credentials authentication process flow:",
              error,
            );
            return null;
          }
        },
      }),
    ],

    callbacks: {
      async jwt({ token, user }) {
        if (user) {
          token.id = (user as any).id;
          token.role = (user as any).role;
          token.ticketNo = (user as any).ticketNo; // I attach the database ticketNo attribute to the JWT token.
        }
        return token;
      },
      async session({ session, token }) {
        if (session.user) {
          (session.user as any).id = token.id;
          (session.user as any).role = token.role;
          (session.user as any).ticketNo = token.ticketNo as string; // I attach the database ticketNo attribute to the active user session.
          // I derive the super-admin (HOD C&IT) flag from the ticket via the SUPERADMIN_TICKETS env.
          (session.user as any).isSuperAdmin = isSuperAdmin(token.ticketNo as string);
        }
        return session;
      },
    },
  };
}
