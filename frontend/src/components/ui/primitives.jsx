import React from "react";
import { cva } from "class-variance-authority";
import { AlertCircle, Inbox, Loader2 } from "lucide-react";
import { cn } from "../../lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 font-jakarta font-semibold transition-all focus-visible:outline-none disabled:opacity-50 disabled:pointer-events-none select-none",
  {
    variants: {
      variant: {
        primary: "bg-primary text-white hover:bg-primary-dark active:scale-[0.98] shadow-card",
        secondary: "bg-secondary text-[#001F28] hover:bg-secondary-dark hover:text-white active:scale-[0.98]",
        espresso: "bg-espresso text-cream hover:bg-espresso-soft active:scale-[0.98]",
        outline: "border border-primary/30 bg-white text-primary hover:bg-primary-soft",
        ghost: "bg-transparent text-espresso hover:bg-primary-soft/70",
        danger: "bg-danger text-white hover:bg-danger-foreground"
      },
      size: {
        sm: "min-h-[38px] px-3.5 py-1.5 text-xs rounded-full",
        md: "min-h-[44px] px-5 py-2.5 text-sm rounded-full",
        lg: "min-h-[48px] px-6 py-3 text-sm rounded-full",
        icon: "h-11 w-11 rounded-xl"
      }
    },
    defaultVariants: {
      variant: "primary",
      size: "md"
    }
  }
);

export const Button = React.forwardRef(({ className, variant, size, type = "button", ...props }, ref) => (
  <button
    ref={ref}
    type={type}
    className={cn(buttonVariants({ variant, size }), className)}
    {...props}
  />
));
Button.displayName = "Button";

export function Card({ className, ...props }) {
  return (
    <div
      className={cn(
        "rounded-2xl bg-white border border-primary/10 shadow-card",
        className
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }) {
  return <div className={cn("p-5 pb-3", className)} {...props} />;
}

export function CardTitle({ className, ...props }) {
  return (
    <h2
      className={cn("font-jakarta font-bold text-base sm:text-lg text-espresso tracking-tight", className)}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }) {
  return <p className={cn("text-xs sm:text-sm text-mutedslate mt-0.5", className)} {...props} />;
}

export function CardContent({ className, ...props }) {
  return <div className={cn("p-5 pt-2", className)} {...props} />;
}

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-jakarta font-semibold border",
  {
    variants: {
      variant: {
        default: "bg-canvas text-espresso border-primary/15",
        primary: "bg-primary-soft text-primary-dark border-primary/25",
        secondary: "bg-sky-50 text-secondary-dark border-secondary/30",
        cream: "bg-cream text-espresso border-cream-dark/25",
        success: "bg-emerald-50 text-emerald-800 border-emerald-200",
        warning: "bg-amber-50 text-amber-800 border-amber-200",
        danger: "bg-danger-soft text-danger-foreground border-danger/30",
        outline: "bg-white text-mutedslate border-slate-300"
      }
    },
    defaultVariants: {
      variant: "default"
    }
  }
);

export function Badge({ className, variant, ...props }) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export const Input = React.forwardRef(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "w-full min-h-[44px] rounded-xl border border-primary/20 bg-white px-3.5 py-2 text-sm text-espresso placeholder:text-slate-400 transition-colors focus:border-primary focus:ring-2 focus:ring-secondary/30 focus:outline-none",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "w-full rounded-xl border border-primary/20 bg-white px-3.5 py-2.5 text-sm text-espresso placeholder:text-slate-400 transition-colors focus:border-primary focus:ring-2 focus:ring-secondary/30 focus:outline-none",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export const SelectNative = React.forwardRef(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "w-full min-h-[44px] rounded-xl border border-primary/20 bg-white px-3.5 py-2 text-sm text-espresso transition-colors focus:border-primary focus:ring-2 focus:ring-secondary/30 focus:outline-none",
      className
    )}
    {...props}
  >
    {children}
  </select>
));
SelectNative.displayName = "SelectNative";

export function StateBox({ state = "empty", title, description, action }) {
  const iconMap = {
    loading: <Loader2 className="w-6 h-6 text-primary animate-spin" aria-hidden="true" />,
    error: <AlertCircle className="w-6 h-6 text-danger" aria-hidden="true" />,
    empty: <Inbox className="w-6 h-6 text-primary/70" aria-hidden="true" />
  };

  return (
    <div
      role={state === "error" ? "alert" : "status"}
      className={cn(
        "rounded-2xl border p-6 text-center flex flex-col items-center justify-center gap-2",
        state === "error"
          ? "bg-danger-soft/40 border-danger/25"
          : "bg-primary-soft/40 border-primary/15"
      )}
    >
      <div className="w-11 h-11 rounded-full bg-white flex items-center justify-center shadow-card">
        {iconMap[state]}
      </div>
      <p className="font-jakarta font-bold text-sm text-espresso">{title}</p>
      {description && <p className="text-xs text-mutedslate max-w-md">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
