import { permanentRedirect } from "next/navigation";

export default function NoticiaIndexPage() {
  permanentRedirect("/categoria/noticias");
}
