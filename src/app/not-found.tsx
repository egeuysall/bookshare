import { Empty } from '@/components/composed/states';

export default function NotFound() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12">
      <Empty title="Page not found" text="The page you asked for does not exist." href={{ to: '/books', label: 'Browse books' }} />
    </div>
  );
}
