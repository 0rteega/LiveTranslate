import { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { prisma } from '@/lib/db';
import bcrypt from 'bcryptjs';

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        const user = await prisma.user.findUnique({
          where: { email: credentials.email.toLowerCase().trim() },
        });
        if (!user) return null;

        const valid = await bcrypt.compare(credentials.password, user.hashedPassword);
        if (!valid) return null;

        if (!user.approved) {
          throw new Error('PENDING_APPROVAL');
        }

        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  ],
  session: { strategy: 'jwt' },
  pages: {
    signIn: '/login',
  },
  callbacks: {
    async redirect({ url, baseUrl }) {
      // The installed operator opens on localhost even when the attendee address changes.
      const base = new URL(baseUrl);
      const local = new URL(base);
      local.hostname = 'localhost';
      try {
        const destination = new URL(url, base);
        if (destination.origin === base.origin || destination.origin === local.origin) {
          return destination.href;
        }
      } catch {
        // Use the configured origin if the callback URL is invalid.
      }
      return baseUrl;
    },
    async jwt({ token, user }) {
      if (user) token.id = user.id;
      // JWTs remain valid cryptographically after an account is deleted.
      // Recheck the stable user ID so removing access invalidates existing sessions.
      if (typeof token.id !== 'string') throw new Error('Invalid session');
      const account = await prisma.user.findUnique({
        where: { id: token.id },
        select: { approved: true },
      });
      if (!account?.approved) throw new Error('Account is no longer active');
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.id) {
        (session.user as any).id = token.id;
      }
      return session;
    },
  },
};
