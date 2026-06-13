import { Badge } from "@/components/ui";

export default function FAQPage() {
  const faqs = [
    {
      q: "What is Metis?",
      a: "Metis is an AI-native solution engineering workspace. It transforms business requirements into validated architecture, risk models, and compliance mappings."
    },
    {
      q: "Is my data used to train your models?",
      a: "No. Enterprise and Team tier data is strictly isolated. We do not use your private architecture data to train foundation models."
    },
    {
      q: "Does Metis support custom frameworks?",
      a: "Yes. Enterprise customers can upload their own compliance matrices and custom architectural principles for the AI to follow."
    },
    {
      q: "Can I export the generated architectures?",
      a: "Yes. You can export the artifacts as JSON for programmatic use, or as Markdown/PDF for executive presentations."
    }
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-background p-12 custom-scrollbar">
      <div className="max-w-4xl mx-auto space-y-12">
        <header className="space-y-4">
          <Badge tone="primary">Help Center</Badge>
          <h1 className="text-5xl font-black uppercase italic">Frequently Asked Questions</h1>
        </header>

        <div className="space-y-6">
          {faqs.map((faq, i) => (
            <div key={i} className="p-8 bg-white dark:bg-white/[0.02] border border-border/40 rounded-[2rem] space-y-4">
              <h3 className="text-xl font-black">{faq.q}</h3>
              <p className="text-secondary leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
