import Image from "next/image";

interface WorkspaceLoaderProps {
  label?: string;
  className?: string;
}

export default function WorkspaceLoader({
  label = "Loading workspace",
  className = "min-h-screen",
}: WorkspaceLoaderProps) {
  return (
    <div
      aria-label={label}
      className={`workspace-loader ${className}`}
      role="status"
    >
      <div className="workspace-loader__content">
        <div aria-hidden="true" className="workspace-loader__stage">
          <span className="workspace-loader__orbit workspace-loader__orbit--outer" />
          <span className="workspace-loader__orbit workspace-loader__orbit--inner" />
          <span className="workspace-loader__core">
            <Image
              alt=""
              className="relative z-[1] h-[44px] w-[40px] object-contain"
              height={968}
              src="/logo.png"
              width={855}
            />
            <span className="workspace-loader__beam" />
          </span>
        </div>
        <p className="mt-3 text-[13px] font-medium text-ink">{label}</p>
        <span aria-hidden="true" className="workspace-loader__dots">
          <span />
          <span />
          <span />
        </span>
      </div>
    </div>
  );
}
