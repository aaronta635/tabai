/** Piece assignment shell while Postgres and media signing resolve. */
export default function StudentPieceWorkLoading() {
  return (
    <div className="student-assignment space-y-5" aria-busy="true">
      <header className="studio-page-head">
        <div className="skeleton h-5 w-32" />
        <div className="skeleton mt-3 h-9 w-72 max-w-full" />
        <div className="skeleton mt-2 h-4 w-56 max-w-full" />
      </header>
      <div className="student-material student-context space-y-3">
        <div className="skeleton h-4 w-24" />
        <div className="skeleton h-8 w-64 max-w-full" />
        <div className="skeleton h-4 w-40" />
      </div>
      <div className="student-assignment-desk space-y-3">
        <div className="skeleton piece-video-sm w-full max-w-md" />
        <div className="skeleton h-11 w-36" />
        <div className="skeleton h-48 w-full" />
      </div>
    </div>
  );
}