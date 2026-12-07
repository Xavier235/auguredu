import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

export const Route = createFileRoute("/upgrade")({
  component: UpgradeRedirect,
});

function UpgradeRedirect() {
  const navigate = useNavigate();
  useEffect(() => {
    navigate({ to: "/pricing", replace: true });
  }, [navigate]);
  return null;
}
