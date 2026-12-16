"use client";

import UploadDropzone, { type UploadDropzoneProps } from "./UploadDropzone";

export type UploaderProps = UploadDropzoneProps;

/** The one place the admin panel binds to the media agent's UploadDropzone (contract: props accept/multiple/showId/as/onUploaded). */
export default function Uploader(props: UploaderProps) {
  return <UploadDropzone {...props} />;
}
