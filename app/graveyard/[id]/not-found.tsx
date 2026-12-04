import Link from 'next/link';

export default function PatentNotFound() {
  return (
    <div className="not-found">
      <p className="not-found__code">404</p>
      <p className="not-found__message">
        No patent with that number exists in the graveyard.
      </p>
      <Link href="/graveyard" className="btn btn--secondary">
        Back to Graveyard
      </Link>
    </div>
  );
}
