import { Link } from 'react-router';
import { BRAND } from '../../config/brand';

/**
 * Strictly DEV-only route (/demo). Tree-shaken completely out of production builds via import.meta.env.DEV.
 */
export default function DemoSandboxPage() {
  return (
    <div className="mx-auto max-w-2xl p-8">
      <div className="rounded-lg border border-amber-300 bg-amber-soft p-6 text-amber-text">
        <h1 className="text-lg font-extrabold">{BRAND.displayName} — Development Sandbox</h1>
        <p className="mt-2 text-sm">
          This route only exists in <code className="font-mono">import.meta.env.DEV</code> mode and is excluded from production bundles.
        </p>
        <Link to="/" className="mt-4 inline-flex rounded-md bg-petrol px-4 py-2 text-sm font-semibold text-white">
          Return Home
        </Link>
      </div>
    </div>
  );
}
