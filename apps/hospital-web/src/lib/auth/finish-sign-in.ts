import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { RETURN_COOKIE } from "./session";
import { workstationRetryPath } from "../workstation-retry";

export async function finishSignIn(home: string): Promise<never> {
  const store = await cookies();
  const pending = store.get(RETURN_COOKIE)?.value;
  store.delete(RETURN_COOKIE);
  redirect(pending ? workstationRetryPath(pending) : home);
}
