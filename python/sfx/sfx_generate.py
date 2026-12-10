"""Make sound effects from words, on this machine, for the video studio.

Reads one job as JSON on stdin and writes each sound as a WAV file:

    {"engine": "stable-audio" | "mmaudio",
     "fullPrecision": false,
     "negativePrompt": "music, speech",
     "stableAudio": {"model": "stabilityai/stable-audio-open-1.0", "steps": 100, "guidance": 7},
     "mmaudio": {"variant": "large_44k_v2", "steps": 25, "guidance": 4.5, "dir": "where MMAudio was cloned"},
     "items": [{"id": "...", "prompt": "jet airliner passing overhead", "durationSec": 6,
                "video": "optional clip to watch (MMAudio only)", "seed": 1, "outFile": "..."}]}

The last line of stdout is {"items": [{"id": "...", "error": "only when it failed"}]}.
Progress goes to stderr. Exit code 2: the model is not installed for this Python.
Exit code 3: the model's files may not be downloaded yet (Stable Audio Open asks you to
accept its licence on Hugging Face once). The process loads the model, makes the sounds
and ends, so the graphics card's memory is free again for Blender and the voices.
"""

import json
import os
import sys


def log(message):
    print(message, file=sys.stderr, flush=True)


def write_wav(path, audio, rate):
    """audio: a torch tensor, (channels, samples) or (samples,), any float type."""
    import soundfile as sf

    data = audio.detach().float().cpu()
    if data.dim() == 2:
        data = data.mean(dim=0)
    peak = float(data.abs().max()) if data.numel() else 0.0
    if peak > 1.0:
        data = data / peak
    sf.write(path, data.numpy(), int(rate), subtype="PCM_16")


def pick_device(torch):
    if torch.cuda.is_available():
        return "cuda"
    if getattr(torch.backends, "mps", None) is not None and torch.backends.mps.is_available():
        return "mps"
    return "cpu"


def run_stable_audio(job):
    try:
        import torch
        from diffusers import StableAudioPipeline
    except ImportError as err:
        log(f"Stable Audio Open is not installed for this Python ({sys.executable}): {err}. Run: npm run setup:sfx")
        sys.exit(2)

    cfg = job.get("stableAudio") or {}
    model = cfg.get("model") or "stabilityai/stable-audio-open-1.0"
    device = pick_device(torch)
    half = device == "cuda" and not job.get("fullPrecision")
    log(f"Loading Stable Audio Open ({device}{', half precision' if half else ''})...")
    try:
        pipe = StableAudioPipeline.from_pretrained(model, torch_dtype=torch.float16 if half else torch.float32)
    except Exception as err:  # noqa: BLE001 - whatever the download raised, its text says why
        text = str(err)
        if "gated" in text.lower() or "401" in text or "403" in text or "restricted" in text.lower():
            log(
                f"Stable Audio Open's files cannot be downloaded yet. Open https://huggingface.co/{model} while signed in to Hugging Face, "
                "accept the licence there, then run: npm run setup:sfx"
            )
            sys.exit(3)
        raise
    if device == "cuda":
        # Parts of the model wait in main memory until their turn, which is what lets it fit a card with 8 GB.
        try:
            pipe.enable_model_cpu_offload()
        except Exception:  # noqa: BLE001 - without accelerate the whole model goes to the card
            pipe = pipe.to(device)
    else:
        pipe = pipe.to(device)
    rate = pipe.vae.sampling_rate

    results = []
    items = job.get("items", [])
    for i, item in enumerate(items, 1):
        log(f"Making {item['id']} ({i}/{len(items)}): {item['prompt']}")
        try:
            generator = torch.Generator("cpu").manual_seed(int(item.get("seed", 0)))
            with torch.inference_mode():
                audio = pipe(
                    item["prompt"],
                    negative_prompt=job.get("negativePrompt") or None,
                    num_inference_steps=int(cfg.get("steps", 100)),
                    guidance_scale=float(cfg.get("guidance", 7)),
                    audio_end_in_s=float(item.get("durationSec", 5)),
                    num_waveforms_per_prompt=1,
                    generator=generator,
                ).audios[0]
            write_wav(item["outFile"], audio, rate)
            results.append({"id": item["id"]})
        except Exception as err:  # noqa: BLE001 - one sound failing must not lose the others
            results.append({"id": item["id"], "error": str(err).splitlines()[0][:300] if str(err) else type(err).__name__})
            if device == "cuda":
                torch.cuda.empty_cache()
    return results


def run_mmaudio(job):
    try:
        import torch
        from mmaudio.eval_utils import all_model_cfg, generate, load_video
        from mmaudio.model.flow_matching import FlowMatching
        from mmaudio.model.networks import get_my_mmaudio
        from mmaudio.model.utils.features_utils import FeaturesUtils
    except ImportError as err:
        log(f"MMAudio is not installed for this Python ({sys.executable}): {err}. Run: npm run setup:sfx -- --engine mmaudio")
        sys.exit(2)

    cfg = job.get("mmaudio") or {}
    if cfg.get("dir"):
        # MMAudio keeps its model files in ./weights and ./ext_weights of wherever it is run from.
        os.makedirs(cfg["dir"], exist_ok=True)
        os.chdir(cfg["dir"])
    variant = cfg.get("variant") or "large_44k_v2"
    if variant not in all_model_cfg:
        log(f'MMAudio has no model called "{variant}". Use one of: {", ".join(all_model_cfg)}')
        sys.exit(1)
    model = all_model_cfg[variant]
    log("Downloading MMAudio's model files if they are not here yet...")
    model.download_if_needed()
    seq_cfg = model.seq_cfg

    device = pick_device(torch)
    dtype = torch.float32 if job.get("fullPrecision") or device == "cpu" else torch.bfloat16
    log(f"Loading MMAudio {variant} ({device}{'' if dtype == torch.float32 else ', half precision'})...")
    torch.backends.cuda.matmul.allow_tf32 = True
    torch.backends.cudnn.allow_tf32 = True
    net = get_my_mmaudio(model.model_name).to(device, dtype).eval()
    net.load_weights(torch.load(model.model_path, map_location=device, weights_only=True))
    features = FeaturesUtils(
        tod_vae_ckpt=model.vae_path,
        synchformer_ckpt=model.synchformer_ckpt,
        enable_conditions=True,
        mode=model.mode,
        bigvgan_vocoder_ckpt=model.bigvgan_16k_path,
        need_vae_encoder=False,
    )
    features = features.to(device, dtype).eval()
    fm = FlowMatching(min_sigma=0, inference_mode="euler", num_steps=int(cfg.get("steps", 25)))

    results = []
    items = job.get("items", [])
    for i, item in enumerate(items, 1):
        watching = bool(item.get("video"))
        log(f"Making {item['id']} ({i}/{len(items)}){' while watching the picture' if watching else ''}: {item['prompt']}")
        try:
            with torch.inference_mode():
                duration = float(item.get("durationSec", 8))
                clip_frames = sync_frames = None
                if watching:
                    video = load_video(item["video"], duration)
                    clip_frames = video.clip_frames.unsqueeze(0)
                    sync_frames = video.sync_frames.unsqueeze(0)
                    duration = video.duration_sec
                seq_cfg.duration = duration
                net.update_seq_lengths(seq_cfg.latent_seq_len, seq_cfg.clip_seq_len, seq_cfg.sync_seq_len)
                rng = torch.Generator(device=device)
                rng.manual_seed(int(item.get("seed", 42)))
                audios = generate(
                    clip_frames,
                    sync_frames,
                    [item["prompt"]],
                    negative_text=[job.get("negativePrompt") or ""],
                    feature_utils=features,
                    net=net,
                    fm=fm,
                    rng=rng,
                    cfg_strength=float(cfg.get("guidance", 4.5)),
                )
            write_wav(item["outFile"], audios.float().cpu()[0], seq_cfg.sampling_rate)
            results.append({"id": item["id"]})
        except Exception as err:  # noqa: BLE001 - one sound failing must not lose the others
            results.append({"id": item["id"], "error": str(err).splitlines()[0][:300] if str(err) else type(err).__name__})
            if device == "cuda":
                torch.cuda.empty_cache()
    return results


def main():
    job = json.load(sys.stdin)
    engine = job.get("engine")
    if engine == "stable-audio":
        results = run_stable_audio(job)
    elif engine == "mmaudio":
        results = run_mmaudio(job)
    else:
        log(f'Unknown sound engine "{engine}". Use "stable-audio" or "mmaudio".')
        sys.exit(1)
    print(json.dumps({"items": results}))


if __name__ == "__main__":
    main()
