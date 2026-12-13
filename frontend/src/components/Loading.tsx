
export default function Loading({
  message = 'Loading...',
}: {
  message?: string;
}) {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center gap-3">
      <div className="h-9 w-9 animate-spin rounded-full border-4 border-gray-200 border-t-brand" />
      <p className="text-sm text-gray-500">{message}</p>
    </div>
  );
}
