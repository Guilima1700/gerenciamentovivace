import { Gem } from "lucide-react";
export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <Gem size={27} strokeWidth={1.3} />
      </span>
      <span>
        Vivace<small>JOALHERIA</small>
      </span>
    </div>
  );
}
