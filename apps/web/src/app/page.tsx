import Link from "next/link";
import { Button } from "@blackdog/ui";

const features = [
  {
    title: "AI-Powered Design",
    description:
      "Upload a floorplan and let AI parse it into a 3D room. Get furniture recommendations based on your style and budget.",
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 0 0-2.455 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z" />
      </svg>
    ),
  },
  {
    title: "Real Furniture",
    description:
      "Browse real products from Amazon with actual prices. Place them in your room to see how they fit before you buy.",
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993 1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 0 1-1.12-1.243l1.264-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007ZM8.625 10.5a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm7.5 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
      </svg>
    ),
  },
  {
    title: "Collaborate Live",
    description:
      "Share your design with a link. Get feedback, co-edit in real time, and buy the entire room with one click.",
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M18 18.72a9.094 9.094 0 0 0 3.741-.479 3 3 0 0 0-4.682-2.72m.94 3.198.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0 1 12 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 0 1 6 18.719m12 0a5.971 5.971 0 0 0-.941-3.197m0 0A5.995 5.995 0 0 0 12 12.75a5.995 5.995 0 0 0-5.058 2.772m0 0a3 3 0 0 0-4.681 2.72 8.986 8.986 0 0 0 3.74.477m.94-3.197a5.971 5.971 0 0 0-.94 3.197M15 6.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm6 3a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Zm-13.5 0a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Z" />
      </svg>
    ),
  },
];

const steps = [
  {
    number: "01",
    title: "Upload your floorplan or enter an address",
    description: "Drag and drop a floorplan image, scan with LiDAR, or simply type your address.",
  },
  {
    number: "02",
    title: "AI generates your 3D room",
    description: "Our AI instantly converts your input into an accurate, interactive 3D model.",
  },
  {
    number: "03",
    title: "Browse and place furniture",
    description: "Search real products from Amazon. Drag them into your room to see how they look and fit.",
  },
  {
    number: "04",
    title: "Share or buy everything",
    description: "Send a link to get feedback, co-edit live, or purchase every item in one checkout.",
  },
];

export default function LandingPage() {
  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="bg-white">
        <div className="mx-auto max-w-[1120px] px-6 py-24 sm:py-32 lg:px-10">
          <div className="mx-auto max-w-2xl text-center">
            <h1 className="text-[32px] font-extrabold tracking-tight text-[#222222] sm:text-[48px] leading-[1.1]">
              Design your space in 3D
            </h1>
            <p className="mx-auto mt-6 max-w-lg text-lg leading-7 text-[#717171]">
              Upload a floorplan, place real furniture from Amazon, preview in AR,
              and buy everything in one click.
            </p>
            <div className="mt-10 flex items-center justify-center gap-x-4">
              <Link href="/projects">
                <Button size="lg" className="px-8 text-base font-semibold">
                  Start designing
                </Button>
              </Link>
              <Link href="#how-it-works">
                <Button variant="outline" size="lg" className="px-8 text-base">
                  How it works
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Divider */}
      <div className="mx-auto w-full max-w-[1120px] border-t border-[#ebebeb]" />

      {/* Feature Cards Section */}
      <section id="features" className="bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-[1120px] px-6 lg:px-10">
          <div className="mx-auto max-w-xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#717171]">
              Capabilities
            </p>
            <h2 className="mt-3 text-[26px] font-bold tracking-tight text-[#222222]">
              Everything you need to design your space
            </h2>
          </div>

          <div className="mx-auto mt-14 grid max-w-5xl grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="group rounded-xl border border-[#dddddd] bg-white p-6 transition-shadow hover:shadow-lg"
              >
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-[#f7f7f7] text-[#222222]">
                  {feature.icon}
                </div>
                <h3 className="text-base font-semibold text-[#222222]">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-[#717171]">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Divider */}
      <div className="mx-auto w-full max-w-[1120px] border-t border-[#ebebeb]" />

      {/* How It Works Section */}
      <section id="how-it-works" className="bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-[1120px] px-6 lg:px-10">
          <div className="mx-auto max-w-xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#717171]">
              Process
            </p>
            <h2 className="mt-3 text-[26px] font-bold tracking-tight text-[#222222]">
              How it works
            </h2>
          </div>

          <div className="mx-auto mt-14 grid max-w-3xl grid-cols-1 gap-8 sm:grid-cols-2">
            {steps.map((step) => (
              <div key={step.number} className="relative flex gap-4">
                <div className="flex-shrink-0">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#222222] text-sm font-bold text-white">
                    {step.number}
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#222222]">
                    {step.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-6 text-[#717171]">
                    {step.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Divider */}
      <div className="mx-auto w-full max-w-[1120px] border-t border-[#ebebeb]" />

      {/* CTA Section */}
      <section className="bg-[#f7f7f7]">
        <div className="mx-auto max-w-[1120px] px-6 py-20 text-center lg:px-10">
          <h2 className="text-[26px] font-bold text-[#222222]">
            Ready to transform your space?
          </h2>
          <p className="mx-auto mt-3 max-w-md text-base text-[#717171]">
            Join thousands of designers and homeowners who use BlackDog to plan
            their perfect room.
          </p>
          <Link href="/projects" className="mt-8 inline-block">
            <Button size="lg" className="px-8 text-base font-semibold">
              Get started free
            </Button>
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#ebebeb] bg-white py-10">
        <div className="mx-auto max-w-[1120px] px-6 lg:px-10">
          <div className="flex flex-col items-center justify-between gap-6 sm:flex-row">
            <p className="text-sm text-[#717171]">
              Built with <span className="font-semibold text-[#222222]">BlackDog</span>
            </p>
            <div className="flex items-center gap-8">
              <Link href="/projects" className="text-sm text-[#717171] transition-colors hover:text-[#222222]">
                Projects
              </Link>
              <Link href="/cart" className="text-sm text-[#717171] transition-colors hover:text-[#222222]">
                Cart
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
