import { LoginScreen } from "@/components/auth/login-screen";
import { LoginModal } from "@/components/auth/login-modal";
import { getCurrentUser } from "@/lib/auth/server";

type LoginModalPageProps = {
  searchParams: Promise<{ error?: string; notice?: string }>;
};

export default async function LoginModalPage({
  searchParams,
}: LoginModalPageProps) {
  const user = await getCurrentUser();
  if (user?.app_metadata?.role === "admin") {
    return null;
  }

  return (
    <LoginModal>
      <LoginScreen modal searchParams={searchParams} />
    </LoginModal>
  );
}
