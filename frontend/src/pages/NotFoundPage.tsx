import { Link } from 'react-router-dom';
import { Card } from '../design-system/index.js';

export function NotFoundPage() {
  return (
    <div className="flex flex-col gap-4">
      <Card title="Page not found">
        <p className="mt-0 text-slate-500">That page does not exist in the portal.</p>
        <Link className="font-semibold text-[#134E4A] hover:underline" to="/">
          Go to your home page
        </Link>
      </Card>
    </div>
  );
}


