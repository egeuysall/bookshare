import { clerkMiddleware } from '@clerk/nextjs/server';

// No path-based protection (deprecated in Clerk). Pages hold no server data; every Convex
// function derives the user from the verified token and checks ownership itself.
export default clerkMiddleware();

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
};
