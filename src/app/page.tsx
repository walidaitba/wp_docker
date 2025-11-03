import WordPressStarter from "@/components/WordPressStarter";

export default function Home() {
  return (
    <div className="font-sans grid grid-rows-[20px_1fr_20px] items-center justify-items-center min-h-screen p-8 pb-20 gap-16 sm:p-20">
      <main className="flex flex-col gap-[32px] row-start-2 items-center">
        <h1 className="text-3xl font-bold text-center mb-4">SiteSpark</h1>
        <p className="text-center mb-8 max-w-lg">
          Launch isolated WordPress environments in Docker containers with a single click.
        </p>
        
        <WordPressStarter />
      </main>
    </div>
  );
}
