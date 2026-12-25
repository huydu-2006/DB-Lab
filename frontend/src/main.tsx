import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Present in production: the app authenticates through Clerk (Google OAuth /
// email + password) and the backend verifies the session JWT. Absent: the
// dev-fallback flow (backend /api/auth/dev/*) or offline demo mode.
const clerkKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY ?? ''

// Loaded only when a key is set, so dev and offline builds never download Clerk.
// eslint-disable-next-line react-refresh/only-export-components -- entry file, never hot-swapped
const ClerkProvider = lazy(() =>
  import('@clerk/react').then((module) => ({ default: module.ClerkProvider })),
)

// eslint-disable-next-line react-refresh/only-export-components -- entry file, never hot-swapped
const ClerkApp = lazy(() =>
  import('./components/ClerkApp').then((module) => ({ default: module.ClerkApp })),
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {clerkKey ? (
      <Suspense fallback={null}>
        <ClerkProvider
          publishableKey={clerkKey}
          appearance={{ cssLayerName: 'clerk' }}
          localization={{ signIn: { start: { titleCombined: 'Sign in or sign up' } } }}
        >
          <ClerkApp />
        </ClerkProvider>
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
