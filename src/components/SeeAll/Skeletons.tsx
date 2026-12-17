/** Designed loading states for the browse pages (used as <Suspense> fallbacks). Server components, no data. */

export function HeroSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading featured shows" className="on-hoard relative min-h-[40rem] md:min-h-[32rem] xl:h-[min(calc(100dvh-7.5rem),46vw,760px)]">
      <div className="skeleton aspect-square !rounded-none md:absolute md:inset-y-0 md:right-0 md:aspect-auto md:w-[44%]" />
      <div className="mx-auto flex h-full max-w-[1600px] flex-col justify-center px-4 py-6 sm:px-6 md:min-h-[32rem] lg:px-10">
        <div className="md:w-[44%]">
          <div className="skeleton h-16 w-4/5 md:h-24" />
          <div className="skeleton mt-5 h-4 w-full" />
          <div className="skeleton mt-2 h-4 w-2/3" />
          <div className="skeleton mt-7 h-13 w-40" />
        </div>
      </div>
    </div>
  );
}

export function ShelfSkeleton({ count = 7 }: { count?: number }) {
  return (
    <div aria-busy="true" className="mx-auto w-full max-w-[1600px] overflow-hidden px-4 pt-10 sm:px-6 md:pt-14 lg:px-10">
      <div className="skeleton mb-3 h-7 w-56 max-w-[60%]" />
      <div className="flex gap-3 overflow-hidden sm:gap-4">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="skeleton aspect-[2/3] w-36 shrink-0  sm:w-44 lg:w-52" />
        ))}
      </div>
    </div>
  );
}

export function GridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div aria-busy="true" className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-x-3 gap-y-8 min-[480px]:grid-cols-[repeat(3,minmax(0,1fr))] sm:gap-x-5 md:grid-cols-[repeat(4,minmax(0,1fr))] xl:grid-cols-[repeat(6,minmax(0,1fr))]">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton aspect-[2/3] w-full " />
      ))}
    </div>
  );
}

export function HeaderSkeleton() {
  return <div aria-busy="true" className="skeleton h-60 w-full !rounded-none md:h-[20rem]" />;
}

export function PageSkeleton({ shelves = 2 }: { shelves?: number }) {
  return (
    <>
      <HeaderSkeleton />
      {Array.from({ length: shelves }, (_, i) => (
        <ShelfSkeleton key={i} />
      ))}
    </>
  );
}

export function GridPageSkeleton() {
  return (
    <>
      <HeaderSkeleton />
      <div className="mx-auto w-full max-w-[1600px] px-4 pt-6 sm:px-6 lg:px-10">
        <GridSkeleton />
      </div>
    </>
  );
}

export function FeedSkeleton() {
  return (
    <div aria-busy="true" className="mx-auto grid h-[calc(100dvh-var(--topnav-h,4rem)-var(--bottomnav-h,4.75rem))] w-full max-w-xl place-items-center py-2 md:h-[calc(100dvh-var(--topnav-h,4rem)-1.5rem)]">
      <div className="skeleton h-full max-w-full " style={{ aspectRatio: "9 / 16" }} />
    </div>
  );
}
