/** Designed loading states for the browse pages (used as <Suspense> fallbacks). Server components, no data. */

export function HeroSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading featured shows" className="relative -mt-[var(--topnav-h,4rem)]">
      <div className="skeleton relative h-[min(82dvh,760px)] min-h-[34rem] !rounded-none md:min-h-[32rem]">
        <div className="mx-auto flex h-full max-w-[1600px] items-end px-4 pb-[4.75rem] sm:px-6 md:items-center md:pb-16 md:pt-[calc(var(--topnav-h,4rem)+2.5rem)] lg:px-10">
          <div className="hero-words w-full p-5 sm:p-7 md:max-w-[50%] md:p-0 lg:max-w-[26rem] xl:max-w-[36rem]">
            <div className="skeleton h-3.5 w-48" />
            <div className="skeleton mt-4 h-10 w-4/5 sm:h-14" />
            <div className="skeleton mt-4 h-4 w-full" />
            <div className="skeleton mt-2 h-4 w-2/3" />
            <div className="mt-6 flex gap-3">
              <div className="skeleton h-11 w-40 !rounded-full" />
              <div className="skeleton h-11 w-28 !rounded-full" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ShelfSkeleton({ count = 7 }: { count?: number }) {
  return (
    <div aria-busy="true" className="mx-auto w-full max-w-[1600px] overflow-hidden px-4 py-4 sm:px-6 sm:py-5 lg:px-10">
      <div className="skeleton mb-3 h-7 w-56 max-w-[60%]" />
      <div className="flex gap-3 overflow-hidden sm:gap-4">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="skeleton aspect-[2/3] w-36 shrink-0 !rounded-[var(--r-md)] sm:w-40 lg:w-44" />
        ))}
      </div>
    </div>
  );
}

export function GridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div aria-busy="true" className="grid grid-cols-2 gap-x-3 gap-y-6 min-[480px]:grid-cols-3 sm:gap-x-4 md:grid-cols-4 xl:grid-cols-6">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton aspect-[2/3] w-full !rounded-[var(--r-md)]" />
      ))}
    </div>
  );
}

export function HeaderSkeleton() {
  return (
    <div aria-busy="true" className="mx-auto w-full max-w-[1600px] px-4 pt-5 sm:px-6 lg:px-10">
      <div className="skeleton h-[10.5rem] w-full !rounded-[var(--r-lg)] sm:h-[13rem]" />
    </div>
  );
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
      <div className="skeleton h-full max-w-full !rounded-[var(--r-lg)]" style={{ aspectRatio: "9 / 16" }} />
    </div>
  );
}
