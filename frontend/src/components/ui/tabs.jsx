import * as TabsPrimitive from "@radix-ui/react-tabs";
import { cn } from "../../lib/utils";

export const Tabs = TabsPrimitive.Root;

export function TabsList({ className, ...props }) {
  return (
    <TabsPrimitive.List
      className={cn(
        "inline-flex flex-wrap items-center gap-1.5 rounded-2xl bg-primary-soft/80 p-1.5 border border-primary/10",
        className
      )}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-jakarta font-semibold text-mutedslate transition-all data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:shadow-card hover:text-espresso",
        className
      )}
      {...props}
    />
  );
}

export function TabsContent({ className, ...props }) {
  return <TabsPrimitive.Content className={cn("mt-4 focus-visible:outline-none", className)} {...props} />;
}
