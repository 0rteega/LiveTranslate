"use client";

export default function PipelineTesting() {

  return (

    <div className="rounded-xl border bg-white p-10 shadow-sm">

      <h2 className="text-3xl font-bold">
        End-to-End Pipeline
      </h2>

      <p className="mt-4 text-muted-foreground">

        This page will validate the complete AI pipeline.

      </p>

      <div className="mt-10 rounded-lg border border-dashed p-10 text-center">

        <p className="text-lg font-medium">
          🚧 Coming in v0.6.2
        </p>

        <p className="mt-3 text-muted-foreground">

          Upload Audio

          <br />

          ↓

          <br />

          Speech

          <br />

          ↓

          <br />

          Translation

          <br />

          ↓

          <br />

          TTS

          <br />

          ↓

          <br />

          Performance Report

        </p>

      </div>

    </div>

  );

}