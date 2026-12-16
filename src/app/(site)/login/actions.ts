"use server";
import { loginViewer, registerViewer, type AuthResult } from "@/lib/auth/viewerPassword";

export type FormState = AuthResult | null;

const field = (fd: FormData, name: string, max: number) => {
  const v = fd.get(name);
  return typeof v === "string" ? v.slice(0, max) : "";
};

export async function signInAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return loginViewer(field(fd, "email", 256), field(fd, "password", 200));
}

export async function signUpAction(_prev: FormState, fd: FormData): Promise<FormState> {
  return registerViewer(field(fd, "name", 200), field(fd, "email", 256), field(fd, "password", 200));
}
