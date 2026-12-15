import Link from "next/link";
import { logout } from "@/app/actions";

export default function AdminBar() {
  return (
    <header className="bar">
      <div className="bar-in">
        <Link href="/" className="brand">CFC <span>Raffle Draw</span></Link>
        <form action={logout}><button className="btn">Sign out</button></form>
      </div>
    </header>
  );
}
