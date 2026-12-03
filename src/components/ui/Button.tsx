import React from "react";
import Link from "next/link";

type ButtonVariant =
  | "primary"
  | "dark"
  | "secondary"
  | "outline"
  | "gold"
  | "ghost";
type ButtonSize = "sm" | "md" | "lg";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[#315CF5] text-white border-transparent hover:bg-[#244CE0] active:bg-[#1B3EC2]",
  dark: "bg-[#111111] text-white border-transparent hover:bg-[#262626] active:bg-black",
  secondary:
    "bg-[#F5F6F8] text-[#111111] border-[#E2E5EB] hover:bg-[#ECEEF2] hover:border-[#CBD0D9]",
  outline:
    "bg-white text-[#111111] border-[#E2E5EB] hover:bg-[#F5F6F8] hover:border-[#CBD0D9]",
  gold: "bg-[#C9A45C] text-[#111111] border-transparent hover:bg-[#B58E44]",
  ghost:
    "bg-transparent text-[#111111] border-transparent hover:bg-[#F5F6F8]",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "px-3.5 py-2 text-[13px] rounded-lg",
  md: "px-[18px] py-2.5 text-sm rounded-[10px]",
  lg: "px-6 py-3 text-[15px] rounded-xl",
};

const BASE_CLASSES =
  "inline-flex items-center justify-center gap-2 font-medium leading-tight border transition-colors whitespace-nowrap focus-ring disabled:opacity-50 disabled:cursor-not-allowed";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    />
  );
}

interface LinkButtonProps {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children: React.ReactNode;
  external?: boolean;
}

export function LinkButton({
  href,
  variant = "primary",
  size = "md",
  className = "",
  children,
  external = false,
}: LinkButtonProps) {
  const classes = `${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`;
  if (external) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={classes}
      >
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={classes}>
      {children}
    </Link>
  );
}
