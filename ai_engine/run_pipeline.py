"""
Command-line entry point for the unified surveillance pipeline.

Usage:
    python -m ai_engine.run_pipeline VIDEO --config CONFIG.json
"""

import argparse
import json

from ai_engine.pipeline.video_analysis_pipeline import VideoAnalysisPipeline


def load_config(config_path):
    with open(config_path, encoding="utf-8") as file:
        return json.load(file)


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Run the unified surveillance pipeline on one video."
    )
    parser.add_argument("video", help="Input video file")
    parser.add_argument("--config", required=True, help="JSON configuration")
    parser.add_argument("--output-dir", default="outputs")

    args = parser.parse_args(argv)

    # Configuration keys are the VideoAnalysisPipeline arguments.
    pipeline = VideoAnalysisPipeline(**load_config(args.config))

    pipeline.run(video_path=args.video, output_dir=args.output_dir)


if __name__ == "__main__":
    main()
