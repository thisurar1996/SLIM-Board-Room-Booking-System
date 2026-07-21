interface Props {
  inverse?: boolean;
  className?: string;
}

export default function PoweredBy({ inverse = false, className = '' }: Props) {
  return (
    <div
      className={`flex items-center justify-center gap-2 text-xs ${
        inverse ? 'text-white/60' : 'text-gray-400'
      } ${className}`}
      aria-label="Powered by SLIM-IT"
    >
      <span>Powered by</span>
      <span
        className={`font-bold tracking-[0.16em] ${
          inverse ? 'text-white' : 'text-[#0077B5]'
        }`}
      >
        SLIM-IT
      </span>
    </div>
  );
}
