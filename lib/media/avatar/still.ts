// Free, offline stand-in for a talking avatar: the persona portrait with a slow push-in that reframes every
// 3.5 s (wide, then tighter on the face) like jump cuts. No lip-sync. For layout and caption work only.
import { ffmpeg, probeDuration } from "../ffmpeg";

export async function renderStill(image: string, audio: string, out: string) {
  const seconds = await probeDuration(audio);
  const chunk = 105; // frames per framing = 3.5 s at 30 fps
  const tight = `mod(floor(on/${chunk}),2)`;
  const t = `(mod(on,${chunk})/${chunk})`;
  const zoom = `if(${tight},1.18+0.05*${t},1.0+0.06*${t})`;
  const y = `if(${tight},max(0,min(ih-ih/zoom,ih*0.47-ih/zoom/2)),ih/2-ih/zoom/2)`;
  await ffmpeg([
    "-loop", "1", "-framerate", "30", "-t", seconds.toFixed(3), "-i", image,
    "-vf", `scale=1296:2304,zoompan=z='${zoom}':x='iw/2-iw/zoom/2':y='${y}':d=1:s=1080x1920:fps=30,setsar=1,format=yuv420p`,
    "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", out,
  ]);
}
