interface AvatarProps {
  initials: string;
  size?: "sm" | "md";
  /** Shows the green presence dot on the bottom-right corner. */
  online?: boolean;
}

const sizeClasses = {
  sm: "w-8 h-8 text-label-md",
  md: "w-10 h-10 text-headline-sm",
};

export function Avatar({ initials, size = "md", online = false }: AvatarProps) {
  const circle = (
    <div
      className={`${sizeClasses[size]} rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-bold border border-outline-variant`}
    >
      {initials}
    </div>
  );

  if (!online) return circle;

  return (
    <div className="relative">
      {circle}
      <div className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 border-2 border-surface rounded-full"></div>
    </div>
  );
}
