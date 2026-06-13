import { CheckCircle2 } from "lucide-react";
import { Badge, Button } from "@/components/ui";

export default function PricingPage() {
  return (
    <div className="flex-1 overflow-y-auto bg-background p-12 custom-scrollbar">
      <div className="max-w-7xl mx-auto space-y-16">
        <header className="text-center space-y-4 max-w-2xl mx-auto">
          <Badge tone="primary">Simple Pricing</Badge>
          <h1 className="text-5xl font-black uppercase italic">Scale Your Architecture</h1>
          <p className="text-xl text-secondary">Start free, upgrade when you need enterprise capabilities and higher limits.</p>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <PricingCard
            title="Free"
            price="$0"
            description="For individual architects and students."
            features={["1 User", "5 Projects", "5 Workflows / Project", "Basic Generation"]}
          />
          <PricingCard
            title="Pro"
            price="$49"
            description="For senior engineers and independent consultants."
            features={["5 Users", "20 Projects", "20 Workflows / Project", "Advanced Generation", "Knowledge Base Search"]}
            highlight
          />
          <PricingCard
            title="Team"
            price="$199"
            description="For architecture teams and boutique consultancies."
            features={["25 Users", "200 Projects", "50 Workflows / Project", "Shared Organizations", "Compliance Mapping"]}
          />
          <PricingCard
            title="Enterprise"
            price="Custom"
            description="For global enterprises and highly regulated industries."
            features={["Unlimited Users", "Unlimited Projects", "Custom Workflows", "SSO / SAML", "Bring Your Own Key", "Custom Governance"]}
          />
        </div>
      </div>
    </div>
  );
}

function PricingCard({ title, price, description, features, highlight = false }: any) {
  return (
    <div className={`p-8 rounded-[2.5rem] border ${highlight ? 'border-primary shadow-2xl shadow-primary/20 bg-primary/5' : 'border-border/40 bg-white dark:bg-white/[0.02]'} space-y-8 flex flex-col`}>
      <div className="space-y-2">
        <h3 className="text-2xl font-black uppercase italic">{title}</h3>
        <p className="text-sm text-secondary min-h-[40px]">{description}</p>
      </div>
      <div>
        <p className="text-4xl font-black">{price}<span className="text-sm text-secondary font-medium">/mo</span></p>
      </div>
      <Button className="w-full rounded-xl" variant={highlight ? 'primary' : 'outline'}>
        {price === 'Custom' ? 'Contact Sales' : 'Get Started'}
      </Button>
      <div className="flex-1 space-y-4">
        {features.map((f: string) => (
          <div key={f} className="flex items-center gap-3">
            <CheckCircle2 className={`h-4 w-4 ${highlight ? 'text-primary' : 'text-secondary/40'}`} />
            <span className="text-sm font-medium text-foreground/80">{f}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
