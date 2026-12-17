import type { Metadata } from "next";
import { ChevronDown } from "lucide-react";
import TextPage from "@/components/TextPage";

export const metadata: Metadata = {
  title: "Help and support | TaleStream",
  description: "Answers to common questions about TaleStream.",
};

const faqs = [
  {
    question: "What is TaleStream?",
    answer:
      "A streaming app for audiobooks, audio series, short video shows and one-minute bytes. Some titles are sample entries while the catalogue is being built.",
  },
  {
    question: "Do I need an account?",
    answer:
      "No. You can browse, listen and watch without signing in. Sign in to save likes, saves and your progress.",
  },
  {
    question: "Is my progress saved?",
    answer:
      "Signed-in viewers have progress saved to their account. Without an account, progress stays on the device you are using.",
  },
  {
    question: "Can I download titles?",
    answer: "Offline downloads are not available yet.",
  },
  {
    question: "Which devices work?",
    answer:
      "The layout works on phones, tablets and desktops. Some hover effects only appear on devices with a mouse.",
  },
  {
    question: "How do I report a problem?",
    answer:
      "Use the contact page. The contact form is a demo at the moment and cannot send your message yet.",
  },
];

export default function HelpPage() {
  return (
    <TextPage title="Help and support" intro="Short answers to the questions we hear most.">

        <div className="divide-y divide-border border-y border-border">
          {faqs.map((faq) => (
            <details key={faq.question} className="group [&::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-lg font-semibold transition-colors duration-200 hover:text-accent [&::-webkit-details-marker]:hidden">
                <span>{faq.question}</span>
                <ChevronDown
                  aria-hidden="true"
                  size={18}
                  strokeWidth={1.75}
                  className="shrink-0 text-muted transition-transform duration-300 ease-[var(--ease)] group-open:rotate-180"
                />
              </summary>
              <p className="max-w-[60ch] pb-6 pr-8 leading-relaxed text-muted group-open:animate-[fade-up_0.35s_var(--ease)_both]">
                {faq.answer}
              </p>
            </details>
          ))}
        </div>
      </TextPage>
  );
}
