import { Composition, Still } from "remotion";
import { Video } from "./Video";
import { Thumbnail } from "./Thumbnail";
import { DURATION, FPS } from "./lib/script";
export const Root = () => (
  <>
    <Composition id="FastMRI" component={Video} durationInFrames={DURATION} fps={FPS} width={1920} height={1080} />
    <Still id="Thumbnail" component={Thumbnail} width={1920} height={1080} />
  </>
);
