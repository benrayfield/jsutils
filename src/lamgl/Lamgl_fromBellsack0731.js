// Experimental Lamgl build from BellSack 0707 with optional instance strips,
// depth tensors and copy-on-write attachments. Original Apache 2.0 notice follows.
	/* Lamgl*.js, opensource/Apache2 (versions before Bellsack256/2025-8-3 are MIT) by Ben F Rayfield.
	...
	I turned GPU into a pure-function of tensors in to tensors out. The function takes a js {} map including code string (eval for GPU) and pointers into GPU memory, and gives back pointers into GPU memory. It can be run up to 10k times per second sequentially, runs up to 2**20=1048576 GPU threads per call (when you use Lamgl({sh:[1024,1024,4], ...})), runs near max flops of the GPU (10 float32 teraflop/sec for example on a gaming GPU) but a few times slower on IO, and I've seen it use up to 7gB of GPU memory. The javascript library defines it as const Lamgl = window.Lamgl = (() => { ... })(); and you can run it entirely by calling only that 1 function without any setup.
	*/
//Depends: Lamgl_depend_WebGL2Glsl3 Lamgl_depend_WebGL2ColorBufferFloat
/*
<<<<<comment added 2026-8-30 by GPT-5.6-sol-ultra in codex

Lamgl is the low-level WebGL tensor runtime. It owns shader compilation, GPU memory reuse, tensor-shaped inputs and outputs, and synchronization between JavaScript and WebGL.

>>>>>
*/
performance.mark('bellsack.startup.scriptStart');
const Lamgl = window.Lamgl = (() => {

/*

	Density is positive inside. Distance is negative inside. Distance between 2 things is normally positive cuz they're normally not intersecting.
	
	I might upgrade Bellsack to use float[900]=>vec4(physicsDensity,physicsColor,graphicsDensity,graphicsColor), where density=0 is how I already define the curvy surfaces but I keep the top 2 densities instead of just 1 float out. And put a 24 bit color with each density so u can color my game objects by shader math. U can put ordinary GL shaders onto my curvy surfaces, thru the 2 color floats in the vec4. Physics repels against only volumes where at least 2 objects collide. So the second highest density being positive proves theres at least 1 collision at that point. Graphics displays the nearest thing the raytrace hits in a direction, so graphics displays the isosurface that occurs at the max density at that point. Physics does not bounce things on it just cuz graphics displays it, cuz theres gotta be at least 2 things there for physics to act on it. The vec4 will hold 8 numbers: 2 densities, 2 reds, 2 greens, and 2 blues.
	Why would physics need a color? Cuz if stuff doesnt bounce against eachother, keeps penetrating deeper into eachother, intersecting the same 3d points, then I want my debugger view, of where are the collision volumes, to be colored the same as the 3d objects that are colliding.
	A use of vec4(physicsDensity,physicsColor,graphicsDensity,graphicsColor) is to do alot of calculations in parallel then merge them by (vec4,vec4)=>vec4 .
	A graphics vec2 can get upgraded to a physics vec2 if some other graphics vec2 intersects it in the 3d volume enclosed by my isosurface.
	Existing gradient calculations should not be affected in Bellsack cuz they just use physicsDensity or graphicsDensity, its just passing a float param,
	among 3 other floats they might not use, but other parts of the code use it.
	2d pic. 3d block of color at each x y z. 900 dimensional smooth space of color at each float[900]. 2 densities. 2 colors. in a vec4.
	
	The more interesting of 3d shapes I can make per data size of game world I have to sync across internet, the less data I need to send across the network. I therefore store the world as small code strings that define many-dimensional shapes, then throw bunch of these shapes together and see what they do.
	
	TODO merge earlier and later todo lists above and below.

	Plan to fix Bellsack physics:
	* 2026-2-9 or earlier [DONE] Fix saddlering bug where balls bounce on invisible things in the middle of ring shaped saddlerings (bottle openings). Fixed by multiprobe, by starting the search for nearest point on isosurface from more points near each ball center so it doesnt get stuck in all of them.
	* 2026-2-9 or earlier [HALF DONE] workaround for 3d surface occurring around a 3d volume. should be 2d surface. makes some walls wavy and search for nearest point on surface keep looking deeper into that "3d surface" instead of stopping at a "2d surface" it should be. The fix was to change q.Opt.AddToDensityForTesting.p from 0 to 0.01 or 0.05 etc.
	* 2026-2-9 DONE tested in Bellsack451, just had to turn other physics forces off to isolate instantMirrorBounce: Make instant/impulse bounce of balls on nonmoving terrain work. The balls do bounce, but sometimes they bounce too fast or slow, maybe its just on eachother.
	* TODO gauss-seidel or similar solver for combo of collision points between balls and other balls, and between balls and terrain/isosurface, so the terrain reshapes correctly when balls hit it. This goes in sfSourceMakerB.
	* 2026-2-9+ [TODO MAYBE] add a few terrain-like monsters and upgrade sfSourceMakerB to do isosurface-isosurface.
	* 2026-2-9+ TODO make single player game world thats fun to play
	* 2026-2-9+ TODO expand the single player world to 20+ players on 1 tomcat, and have ppl try playing it together.
	* 2026-2-9+ TODO expand to more players, bigger worlds, by player-created content. Bellsack goes viral.?
	* 2026-2-9+ TODO mini-LLMs that can sample the game world cuz use the same Lamgl.js GPU library, of 1-10 million params each, trained live in browsers and shared online the same as any other game content. NPCs. AIs to help us make game content. AIs to organize the network. etc.
	
	2026-2-9 Some of Bellsack's physics bugs might be caused by only sampling gradient 1 level deep. My loss function is about 900 dimensions. float[900]=>float. I've been taking 901 samples to compute gradient of loss, then accelerate by the negative gradient of loss. That makes basic physics work, but its sometimes jumpy or bent the wrong shape a little or other weird physics bugs I havent thought of yet. This is a first derivative. First Principles. Gradient at a position is defined as the most downhill direction. Gradient of a ball on a curvy hill in your yard is the most downhill direction from the ball. It points along the ground. The way I compute gradient, to first derivative, works and is mathly correct way to approximate it to that precision, but I could get more precision by sampling from a hypersphere surface. It can point .001 distance in any 900 dimensional direction from current world state. Add these 2 float[900]'s together, and anything in the game could change slightly. The loss function of that different world state gives a different loss number. We look for the point on that hypersphere surface of the lowest loss. Then scale by .001 and you have, in theory, a more accurate float[900] gradient, that may be able to solve gauss-seidel andOr other kinds of recursive solver stuff, but thats for future research. I hope I dont have to use a gauss-seidel solver directly on velocities. I want to do it only by the loss function, cuz Bellsack until recently did all physics by accelerating by the negative gradient of ~900 dimensional loss and thats why balls bounce on curvy saddlepoints etc. See loss_optimizedBy_physicsUseNearestVec4PerBall GLSL function that VarGradientGL takes hundreds of dimensional gradient on to precision of first derivative. I'm talking, consistent to the 30th derivative or however deep of a newton-loop I might use to find a more accurate float[900] gradient of loss. That might be why the physics doesnt work right. This is an option Bellsack should have, among other checkboxes/sliders in the top/red panel, todo. Its possible this will fix physics so well i dont have to gauss-seidel solve cuz this is some kind of recursive solver, and most importantly, physics would still proceed by accelerating by the negative gradient of loss (no need for an impulse solver), but with an impulse-solved more accurate gradient of the loss function of the space of all possible game worlds.
	
	In theory a future version of my Bellsack game engine might do isosurface-isosurface physics, to repel against any 2 isosurfaces containing the same 3d point (they bounce and slide along eachother), BY doing: Store the max 2 floats observed at each point, which exactly equals the MAX of squared number of MINs, aka 2 levels of minimax. For each pair of isovolumes that might intersect, take the MIN density so it acts as AND(densityA,densityB). MAX of squared number of MINs of pairs. And thats what fits in vec2. U just keep the max and the second highest max, float density at each point in world space sampled. This defines the exact 3d volume where there are currently at least 2 shapeshifting blobs colliding (second highest max), so all I gotta do is reduce that to flat 0 or less everywhere, which is as many constraint solving variables as there are 3d points in the volume. Graphics would raytrace highest max at each point. Physics would reduce collision volume of second highest number. I got infinite jacobians between surface and model params.
	
	The loss function of Bellsack, just the ball-terrain and ball-ball collision part, is the sum of min(0,signedDistance(ball,otherBall_or_terrain))**2
	aka penetration depth squared. signedDistance is negative when theres a collision. The tentacles find the nearest point on terrain.
	
	The sha256 hash of Bellsack430.html (found on my github jsutils bellsack) is 929D765A0F255932869A7D56C65300A934E28D2403E847718F5EFEB0D57E4457 and is 546621 bytes, which is the version mentioned in the solana/$bellsack crowdfund of this opensource/Apache2 software starting around 2026-1-16 which occurred on its own of a similar name and is not directly related to the software, and theres a twitter/X group https://x.com/i/communities/2012231519289380905 called "Bellsack Intelligence Eiog5m8Fm3CGZ4ptYtCyryx8DQrvsnGAjBbi6Rd7BAGS". Theres videos and demos and talk about the software there, among other things. https://github.com/benrayfield/jsutils/blob/master/src/bellsack/Bellsack430.html Said that at https://x.com/benrayfield/status/2020951615381922252 2026-2-9 and some other places earlier parts of it.
	
	How much flops does Bellsack cost:
	* Each 3d bellcurve takes maybe 25 flop to sample, mostly cuz of the exp. If theres 100 bellcurves thats 2500 flop per world sample densityAtVec(float[900])=>float.
	* Graphics: Does about 100 samples per pixel. 400x300=120k pixels. 12mil samples per video frame.
	* Physics: Finding nearest point on isosurface to a ball center costs about 50 newton-iterations that do 20 samples each (4 calls of gradientAtXYZ and 4 calls of densityAtXYZ) so thats 1000 samples. Plus another about 1000 samples for linear interpolation using the ballCache, which would otherwise be 1000 samples per dimension but is instead 2 samples per dimension. It got about 20x faster in practice cuz of this optimization that u can turn on/off with a checkbox. So about 2000 world samples per ball per video frame. If theres 100 balls nearby, thats 200k samples per video frame. Seems it could handle alot more balls?
	..
	Theres up to 164 video frames per second, but slower computers might do alot less.
	
	As a statement about game physics math: "The 1 commandment of shapeshifter wrestling physics: Thou shalt not intersect in 3d volume but if u do then repel against that by modelParamsA<-->surfaceJacobian<-->modelParamsB of the 2 isosurfaces A and B.".
	
	Help me mod this, with the smallest change possible, somewhere around lamglLoopBody, VarGradientGL, instantMirrorBounce*, etc. What instantMirrorBounce does for balls, I want to do for ball-isosurface physics. Its a star shaped graph. Theres only 1 isosurface. 100 or so balls may be touching that isosurface. Ignore ball-ball collisions. ball-isosurface only. I will compute (todo) a jacobian J[ballId][varId] that tells the jacobian of per unit change in varIdposition (.p) how much does signedDistance for ballId change? balls have 3 vars X Y Z that also occur in varId, so J[ballId] includes both that ball's X Y Z and around 500 Var's/dimensions of terrain. about 800 dimensions/Vars in total if u count 3 vars per ball and 500 terrain vars. So its numBalls number of signedDistances. We compute rel velocity along each signedDistance. If a signedDistance is negative thats a collision (ball penetrates isosurface). Thats position of signedDistance. velocity of signedDistance is change in that position per sec. So we want to mirror velocity of signedDistance, for all up to 100 ball collisions at once, that in a star-graph all balls each have 1 signedDistance to the shared isosurface. isosurface is in the middle of the star. balls on the outside.
	..
	My game engine is a VERY expensive calculation. If u buy a computer for $1000 u shouldbe able to bounce/roll 100 balls at once. 1 player controlling all 100 balls or 100 players each moving 1 ball. The expensive part is they are 3d balls rolling on a 500 dimensional world. At up to 100 places at once the balls push on a 3d surface but they push in a 500 dimensional direction. The 3d cross sectionof the 500d world is pushed by that, which u see asthe world reshaping. But itsnot reshaping. Every possible thing u see on screen, the 3d curves etc, already existed in 500d multiverse space. The Bellsack game engine is literally a mechanical 500d multiverse sim. opensource/Apache2.
	Ive simed 50k 3d particles live, and might could get it upto a million. I could even put those in Bellsack but to check for collisions it costs 45mil flop per ball-isosurface find nearest point on surface to a given 3d point. My GPU does 10,000,000,000,000 flop per sec.
	
	"If many different player created 25d 37d 9d etc shapes are played together, in theory, the density they each output is summed, and thats the 1 terrain density for that point in the world. Where that density equals 0 is the terrain surface that balls bounce on." -- https://x.com/benrayfield/status/2022738976625561711
	
	[Each ball has one signedDistance.] Each [float[500],ballCenterX,ballCenterY,ballCenterZ,sampleX,sampleY,sampleZ] (503 floats) has 1 nearest point (sampleX,sampleY,sampleZ) where densityAtVec(float[500])==0 and it is the closest point to isosurface (defined as wherever theres 0 density) from (ballCenterX,ballCenterY,ballCenterZ). This is approximate (by newton loop and does 45 megaflop per "find nearest vec3 on isosurface to this given vec3" to compute it pretty accurate). If you change the float[500] you get a different "nearest point" so a different signedDistance. That is optimized, and it runs about 20x faster than the brute force way, using physicsUseNearestVec4PerBall which does a linear interpolation from (nearestX,nearestY,nearestZ) which is a (sampleX,sampleY,sampleZ) it samples at until finding which is the approx nearest and returning that.
	
	[What's the probe func (e.g., raymarch steps)?]
	Its about 50 steps of of gradient-descent to solve a differential-equation relating the normal-vector of the isosurface (which equals the gradient when on the surface but not when searching for it approaching), relates that to the density at the same position, and the cosine distance of that normal-vector vs the direction back to the query point (ball center). Mathly speaking, the nearest point to the ball center that is on the isosurface always has a normal vector pointing exactly at or opposite the ball center.
	
	2026-2-15 (some of this incomplete) It cost me ALOT. It runs just fast enuf to do 100 balls and 100 3d bellcurves at live gaming speed. But I can do something u cant: There are 101 objects that do exact physics on eachother: 100 3d balls and 1 500 dimensional shapeshifting terrain. It doesnt matter how complicated the terrain shape is. If u shape it into a sponge the balls would get stuck in its holes and terrain would stretch. If u shape it into a rubbery tube the balls would squeeze thru that tube. If u shape it into the sum of 20 different 3d fractals each with their own params, the balls would bounce and roll on those fractals.
	
	Bellsack's graphics and physics are based on a vec900=>bit function that I call about a billion times per second, except it returns float instead of bit then I do some gradient optimizations and end up finding about the same solution as if it had been float>0 as true/false.
	
	[[[2026-2-11 https://x.com/benrayfield/status/2021694685543055440
	This is why the Bellsack game engine isnt doing isosurface-isosurface collisions, just ball-isosurface (like in monkeyball or skatepark games but with shapeshifting terrain) and ball-ball and any arbitrary algebra u could add to the combo of dimensions I have code in earlier games to bring in to make that work coming soon in the level editor for rolling balls on curvy shapeshifting surfaces, but the expensive calculation im not confident in is multiple shapeshifting shapes on eachother like what if there was an octopus and a rubiks cube or 2 octopuses. I could make both of those individually pretty easy in theory but simulating physics on the combo would likely be too expensive.

	25 flop per sample of 3d bell curve * 100 bellcurves nearby in any world (2500) * 50 gradient descent steps to find nearest point on isosurface to a given ball center so to bounce on that isosurface (125 kflop) * (4 samples to get a gradient, + waste 1 sample to get density instead of taking average of those 4, = 5) (625 kflop) * do 4 of those to compute 3d gradient (second derivative, joining the direction back to the ball center by cosine distance to the gradient at the sampled point thats looking for the nearest point on the isosurface to that ball center) (2.5 mflop) * 17 GPU threads per ball (42.5 mflop) * 100 balls (4.25 gflop) * 60 FPS video game graphics rate (255 gflop). Plus theres other stuff to compute, and thats just a basic estimate. I've run it up to 164 FPS by varying the options (search for "opt" its a js {} theres a few of them one per js library).

	Quote
	Bellsack Intelligence
	Lambda Rick /acc
	@benrayfield
	1h
	Replying to @benrayfield
	45megaflop per ball-isosurface physics OF EACH BALL per video frame
	4:15 PM Â· Feb 11, 2026
	]]]
	<<<<<https://x.com/benrayfield/status/2021670539341816103
	Community postBellsack Intelligence

	See new posts

	Conversation

	Lambda Rick /acc

	@benrayfield

	Â·
	Mod

	Â·
	10h

	Promote

	How much flops does Bellsack cost:
	* Each 3d bellcurve takes maybe 25 flop to sample, mostly cuz of the exp. If theres 100 bellcurves thats 2500 flop per world sample densityAtVec(float[900])=>float.
	* Graphics: Does about 100 samples per pixel. 400x300=120k pixels. 12mil samples per video frame.
	* Physics: Finding nearest point on isosurface to a ball center costs about 50 newton-iterations that do 20 samples each (4 calls of gradientAtXYZ and 4 calls of densityAtXYZ) so thats 1000 samples. Plus another about 1000 samples for linear interpolation using the ballCache, which would otherwise be 1000 samples per dimension but is instead 2 samples per dimension. It got about 20x faster in practice cuz of this optimization that u can turn on/off with a checkbox. So about 2000 world samples per ball per video frame. If theres 100 balls nearby, thats 200k samples per video frame. Seems it could handle alot more balls?

	Theres up to 164 video frames per second, but slower computers might do alot less.

	1

	50

	Lambda Rick /acc

	@benrayfield

	Â·
	Mod

	Â·
	1h

	"If theres 100 balls nearby, thats 200k samples per video frame. Seems it could handle alot more balls?"
	Forgot to multiply half of that ("so thats 1000 samples" of newton-loop to find nearest point on isosurface to a given point) by the number of GPU threads per ball (multiprobe_vec3Offsets.length which is 17 nearby points to each ball center to start looking for the nearest point on the isosurface from, which escapes some local minimums). So its 17*1000+1000=18000, instead of 2000. It costs me 18000 world samples (float[900]=>float) to find 1 nearest point on the isosurface. It gets very close, alot closer than if i had checked 18000 random points. I got smooth chaotic rolling on saddlepoints, but it seems that costs 18000*2500 = 45megaflop per ball-isosurface physics per video frame. Fortunately I have a 10milllion megaflop/sec GPU so I can do alot of those per video frame at a high FPS.

	2

	7

	Lambda Rick /acc

	@benrayfield

	Â·
	Mod

	45megaflop per ball-isosurface physics OF EACH BALL per video frame

	2:39 PM Â· Feb 11, 2026
	Â·
	12
	Views
	>>>>>
	I pay 42.5 million flop per ball-isosurface calculation so my game physics will work with arbitrary turing-complete combos of any smooth curve u write as GLSL code. It does about a billion float[900]=>float world samples of density at possible world state, per second nomatter what 900 dimensional shape that code defines it will surf it in both graphics and physics. -- https://x.com/benrayfield/status/2021702132114547016


	Ive fit up to 7gB in GPU memory of a browser in a bunch of 16mB 1024x1024x4xFloat32 GL textures.

	Bellsack 300 uses 3 fragment shaders (sfSourceMakerA(funcName)), 1 for graphics and 2 for physics.
	The first physics shader estimates the nearest 3d point on isosurface to each ball (ballCacheVec4).
	The second physics shader uses ballCacheVec4 to compute high dimensional gradient of loss function
	called on nearby part of game state. The graphics shader does raytracing or raymarching.
	Look up opt {}.
	
	Lamgl is a dumb wrapper of WebGL shaders and blocks of GPU memory.
	It only understands code enuf to relay params and copy blocks of memory. It makes no judgement on the content.
	
	2026-1-29 around Bellsack445.html: Plan to fix the physics bug that makes balls/isosurface jumpy: The workaround to add a small constant (.01 or .05) to isosurface everywhere (q.Opt.AddToDensityForTesting.p) seems it did mostly fix the balls going thru the isosurface, cuz the isosurface was 3d in some places and 2d in others, but now its 2d nearly everywhere. Going forward, to fix the jumpyness, I'm planning to try a gauss-seidel impulse/momentum solver, similar to how CannonJS does it. CannonJS is another game engine. Bellsack does true-curves no polygons but can still use the same math cuz I have jacobian of expansion/shrinking at every point on a curvy surface, jacobian between that and model params (such as the 5 Var's per 3d bellcurve).

	Bellsack (238) lets u shoot balls using LB/RB gamepad buttons, loads faster (fixed by using GL uniforms instead of constants, to prevent loop-unrolling optimization). See video of the balls reshaping terrain. Next I need to make it run faster. Play at https://html-preview.github.io/?url=https://github.com/benrayfield/jsutils/blob/master/src/bellsack/bellsack236_moreStableTerrainReshapingCuzBallsAndTerrainHeldNearStartingPositionsBySprings.html

	My GPU API LamglFromBellsack238.js, this time I tested it as a js script src= import and it works. This competes with tensorflow.js and GPU.js and is pure immutable tensors of shape [height,width,4], made for games but can do neuralnets, fractals, etc. https://github.com/benrayfield/jsutils/blob/master/src/lamgl/LamglFromBellsack238.js

	Have bell_5. TODO bell_13 with radius replaced by a mat3 (3x3 rotation) or radius_and_quaternion, which is enuf to make skatepark shapes with.
	Make that one of the "species". A fractal can be a species too.

	
	if u call Lamgl with the same sh/shape, sv vertex shader code string, and sf fragment shader code string, it will call the already JIT compiled GPU stuff from the first call of it. Its returning sometimes as fast as 1/10000 second.
	
	maybe I should make it take an optional WebGL2 as a param Lamgl=MakeLamgl(...hand it a WebGL2 from an existing canvas...);
	
	My game engine is weird cuz the objects are just an infinite set of points, but those points arent moving. Nothing moves. It pops out of existence one place and some other places pop into existence. It doesnt even have to be the same volume. So I cant tell is it moving along its surface, only if that surface is expanding outward or shrinking inward.
	
	2025-12-3 redesigns for multiprobe[[
		Three physics execution paths in Bellsack 380 / 384
		Case	Toggles	GPU passes	What each pass does
		1 Â· Legacy single-pass	chkIsBallCacheOptimization == OFF (cache disabled)	1 shader physicsSimple	For every perturb dimension and every ball it directly calls
		nearestPointOnIsosurfaceFromXYZ â†’ signed-distance â†’ gradient. No intermediate cache.
		2 Â· Two-pass cache (1 probe/ball)	chkIsBallCacheOptimization == ON
		multiprobe == OFF (offsetsPerBall = 1)	A physicsCacheNearestVec4PerBall
		B physicsUseNearestVec4PerBall	A: one Newton solve per ball â†’ writes ballCacheVec4 [numBalls, 1, 4].
		B: VarGradientGL reads that single vec4, computes loss gradient for all Vars.
		3 Â· Three-pass cache (17 probe/ball)	chkIsBallCacheOptimization == ON
		multiprobe == ON (offsetsPerBall â‰ˆ 17)	A0 physicsCacheNearestVec4PerBall (17Ã— threads)
		A1 merge shader (SMERGE)
		B physicsUseNearestVec4PerBall	A0: launches ~17 Newton solves per ball (one per offset) â†’ [numBalls, 17, 4].
		A1: for each row pick the lowest sortVal, drop column-dim â†’ [numBalls, 1, 4].
		B: same as in case 2, now using the merged cache.

		Extra knobs that donâ€™t change the pass count

		cheatTheOptimizationIn_nearestPointOnIsosurfaceFromXYZ_estimateUsingBallCache â€“ when ON, pass B reruns a Newton refine for every perturb sample, but it is still a single shader.

		debugGraphicsOnBallThatUsesSignedDistancePerPixel â€“ lives only in the graphics fragment shader; re-enters a Newton solve per pixel but doesnâ€™t add another physics pass.

		So:

		1 pass if cache optimisation is off.

		2 passes with cache on & single-probe.

		3 passes with cache on & multi-probe (17-sample) upgrade.

		You said:
		2025-12-3-1214pET bellsackCoding2025-12-2+[[[
		YES multiprobe
		YES debugGraphicsOnBallThatUsesSignedDistancePerPixel
		YES cheatTheOptimizationIn_nearestPointOnIsosurfaceFromXYZ_estimateUsingBallCache
		YES chkIsBallCacheOptimization
		]]]

		I probably want to put a few more checkboxes to vary multiprobe_physics multiprobe_graphicsThingABC etc. for each of those, i can vary them separately, and if i do it in debugGraphicsOnBallThatUsesSignedDistancePerPixel or cheatTheOptimizationIn_nearestPointOnIsosurfaceFromXYZ_estimateUsingBallCache or the unchecked of chkIsBallCacheOptimization then it does a loop of numOffsetsPerBall in 1 GPU thread, not the fastest way but ok for infrequently used debug options. Proceed, a little more talking to GPT but i think we got this mostly solved...
	]]
	

	TODO hook in VarTree.html/VarTree.jsp
	which code to call LamGL will be in the tree (.big fields). All this together will remake BellSack and
	scale it up to 30 species near each area and swapping in/out species as you move around the massively
	multiplayer 3d world. LOOK IN BROWSER CONSOLE FOR "test pass" or errors.
	
	2025-9-21[[
		START Lamgl.doBasicTests()
		LamglFromBellsack327.js:177 Youre probably just testing simple stuff in 1 GPU thread. !hasXYAttr && !has_gl_VertexID. You normally do one or the other. Add "in vec2 XY;" for 2 triangles covering the rectangle heightXwidth, or use gl_VertexID (an int) in sv aka vertex shader code string. sv[#version 300 es
						precision highp float;
						void main(){
							gl_Position = vec4(0.,0.,0.,1.0);
							gl_PointSize = 1.0;
						}]
		LamglFromBellsack327.js:1364 testA={result: [Tensor sh=[1,1,4]]}
		LamglFromBellsack327.js:1340 Test pass, one vec4
		LamglFromBellsack327.js:1370 doBasicTests, Lamgl=function () { [native code] }
		LamglFromBellsack327.js:1372 doBasicTests, arr=[Tensor sh=[1,2,4]]
		LamglFromBellsack327.js:1409 testD={result: [Tensor sh=[128,128,4]]}
		LamglFromBellsack327.js:1340 Test pass, testD
		LamglFromBellsack327.js:1458 tenThousandFloatsOut test pass
		LamglFromBellsack327.js:1461 START test testMatmulAC
		LamglFromBellsack327.js:1486 testMatmulAC matAB and matBC created
		LamglFromBellsack327.js:1524 r=0 copyToCpuInMatmulTest=true
		LamglFromBellsack327.js:1586 observed_testMatmulAC4_map=[object Object]
		LamglFromBellsack327.js:1340 Test pass, testMatmulAC_r0
		LamglFromBellsack327.js:1616 repeat_testMatmulAC4=0 testMatmulAC4 secs=0.30049991607666016 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=7.146370208809503 observed_testMatmulAC4.length=1048576
		LamglFromBellsack327.js:1524 r=1 copyToCpuInMatmulTest=true
		LamglFromBellsack327.js:1586 observed_testMatmulAC4_map=[object Object]
		LamglFromBellsack327.js:1340 Test pass, testMatmulAC_r1
		LamglFromBellsack327.js:1616 repeat_testMatmulAC4=1 testMatmulAC4 secs=0.3219001293182373 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=6.671273020449619 observed_testMatmulAC4.length=1048576
		LamglFromBellsack327.js:1524 r=2 copyToCpuInMatmulTest=true
		LamglFromBellsack327.js:1586 observed_testMatmulAC4_map=[object Object]
		LamglFromBellsack327.js:1340 Test pass, testMatmulAC_r2
		LamglFromBellsack327.js:1616 repeat_testMatmulAC4=2 testMatmulAC4 secs=0.25119996070861816 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=8.548901209785596 observed_testMatmulAC4.length=1048576
		LamglFromBellsack327.js:1524 r=3 copyToCpuInMatmulTest=true
		LamglFromBellsack327.js:1586 observed_testMatmulAC4_map=[object Object]
		LamglFromBellsack327.js:1340 Test pass, testMatmulAC_r3
		LamglFromBellsack327.js:1616 repeat_testMatmulAC4=3 testMatmulAC4 secs=0.27810001373291016 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=7.721983250466372 observed_testMatmulAC4.length=1048576
		LamglFromBellsack327.js:1524 r=4 copyToCpuInMatmulTest=true
		LamglFromBellsack327.js:1586 observed_testMatmulAC4_map=[object Object]
		LamglFromBellsack327.js:1340 Test pass, testMatmulAC_r4
		LamglFromBellsack327.js:1616 repeat_testMatmulAC4=4 testMatmulAC4 secs=0.2867000102996826 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=7.490350787763391 observed_testMatmulAC4.length=1048576
		LamglFromBellsack327.js:1524 r=5 copyToCpuInMatmulTest=false
		LamglFromBellsack327.js:1586 observed_testMatmulAC4_map=[object Object]
		LamglFromBellsack327.js:1616 repeat_testMatmulAC4=5 testMatmulAC4 secs=0.00020003318786621094 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=10735.636775615008 observed_testMatmulAC4.length=undefined
		LamglFromBellsack327.js:1524 r=6 copyToCpuInMatmulTest=false
		LamglFromBellsack327.js:1586 observed_testMatmulAC4_map=[object Object]
		LamglFromBellsack327.js:1616 repeat_testMatmulAC4=6 testMatmulAC4 secs=0.00010013580322265625 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=21445.71251128808 observed_testMatmulAC4.length=undefined
		LamglFromBellsack327.js:1524 r=7 copyToCpuInMatmulTest=false
		LamglFromBellsack327.js:1586 observed_testMatmulAC4_map=[object Object]
		LamglFromBellsack327.js:1616 repeat_testMatmulAC4=7 testMatmulAC4 secs=0.00009989738464355469 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=21496.895596040555 observed_testMatmulAC4.length=undefined
		LamglFromBellsack327.js:1524 r=8 copyToCpuInMatmulTest=false
		LamglFromBellsack327.js:1586 observed_testMatmulAC4_map=[object Object]
		LamglFromBellsack327.js:1616 repeat_testMatmulAC4=8 testMatmulAC4 secs=0 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=Infinity observed_testMatmulAC4.length=undefined
		LamglFromBellsack327.js:1524 r=9 copyToCpuInMatmulTest=true
		LamglFromBellsack327.js:1586 observed_testMatmulAC4_map=[object Object]
		LamglFromBellsack327.js:1340 Test pass, testMatmulAC_r9
		LamglFromBellsack327.js:1616 repeat_testMatmulAC4=9 testMatmulAC4 secs=0.2894001007080078 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=7.420466139252378 observed_testMatmulAC4.length=1048576
		LamglFromBellsack327.js:1670 quadTest passed Ã¢â‚¬â€œ Lamgl QUAD geometry ok
		LamglFromBellsack327.js:1688 END Lamgl.doBasicTests()
		LamglFromBellsack327_test.html:5 [Violation] 'click' handler took 8941ms
	]]

	Avoid these bugs in WebGL2 GLSL ES 300:
	-- If you texelFetch the same address twice in the same GPU thread, you'll get all 0s.
	[This is a known bug-like behavior (especially on certain GPUs and drivers, notably Intel and some mobile chipsets), and it boils down to this: In WebGL2 / GLSL ES 300, if you call texelFetch() multiple times with the same coordinates and sampler in the same shader invocation â€” even if in different scopes â€” you may get all 0.0s as the result on the second+ calls. This isn't defined behavior by the spec, but it's a real-world GPU driver optimization bug.]--GPT.
	Does not happen with texture(...) just texelFetch(...). See texelFetchByTexture_glsl.
	-- Some GLSL optimizers are buggy so u have to make sure some code happens like this sometimes:
		//*1.0000001 avoid returning all 0s, force it to to do some calculation
		//thats not from the textures, cuz the glsl optimizer is buggy.
		dot(mul,texelFetch(matCB,ivec2(b,idx*4+3),0))*1.0000001
		I ended up doing just +1 in one shader and -1 in another shader, which is better than * then / of 1.0000001 .

	2025-5-4 did this just reach 1 teraflop/sec when turned off observed_testMatmulAC4?
	testMatmulAC4 secs=0.10042023658752441 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=2.6731211269955195 observed_testMatmulAC4.length=262144 Lamgl_038.html:1408:13
	testMatmulAC4 secs=0.047499895095825195 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=5.651285238808727 observed_testMatmulAC4.length=262144 Lamgl_038.html:1408:13
	testMatmulAC4 secs=0.04397988319396973 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=6.103596383284764 observed_testMatmulAC4.length=262144 Lamgl_038.html:1408:13
	testMatmulAC4 secs=0.05035996437072754 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=5.330334509847906 observed_testMatmulAC4.length=262144 Lamgl_038.html:1408:13
	testMatmulAC4 secs=0.049179792404174805 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=5.4582470335359305 observed_testMatmulAC4.length=262144 Lamgl_038.html:1408:13
	testMatmulAC4 secs=0.00036025047302246094 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=745.1356100877723 observed_testMatmulAC4.length=undefined Lamgl_038.html:1408:13
	testMatmulAC4 secs=0.0002598762512207031 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=1032.9356943510313 observed_testMatmulAC4.length=undefined Lamgl_038.html:1408:13
	testMatmulAC4 secs=0.00028014183044433594 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=958.2126866745737 observed_testMatmulAC4.length=undefined Lamgl_038.html:1408:13
	testMatmulAC4 secs=0.0002799034118652344 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=959.0288814673117 observed_testMatmulAC4.length=undefined Lamgl_038.html:1408:13
	testMatmulAC4 secs=0.00024008750915527344 gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)=1118.073393090987 observed_testMatmulAC4.length=undefined
	...
	something dont seem right here. maybe its just that im not refilling the input matrixs so it doesnt have to move them around GPU memory as much, but its saying 21 teraflops when i raised to multiplying 2 1024x1024 matrixs: secs=0.00009989738464355469 gigaflopPerSec=21496.89559604
		
	2025-5-4-950aET about doBasicTests matmul tests only[[
	Are you recompiling the shader every call?
	no
	let program = vm.cache('program'+cacheKeySuffix, function(){...
	lazyevals it once

	 Are you recreating textures or frameBuffers every call?
	I was but i just fixed that (see .free() in finally block in new code im not giving u yet) and its a little faster but still taking 40ms.

	Are you doing gl.readPixels() after every run?
	yes.its for testing but i guess i shouldnt do that in the speed test

	Are you uploading data from CPU to GPU every time?
	no. it stays in the 2 input textures/tensors.

	 Are you allocating a new canvas or GL context?
	no

	Are you doing unnecessary conversions (e.g., CPU reshape / flatten)?
	no, not in the loop, only before it, and those tests in the loop are still slow. I expect the first 1 to be slow but not those after it.

	Are you launching too many threads or using poor loop structure?
	TinyGLSL is fast even with a million GPU threads. im only using 512*512/4=64k gpu threads which should be ok.
	]]

	The shit i gotta do for pointer-arithmetic to write a GPU memory address with a vec4 value (i do have random-access swarming many vec4 sized particles: gl_Position = vec4((float(idx)+.5)/float(width)*2.-1., (float(idy)+.5)/float(height)*2.-1., 0., 1.0);
	i can read alot faster than i can write in GPU. i read as much as the 3d cube volume of matrix multiplying 2 2d squares or any 3 lengths of a 3d rectangle of compute returning a 2d matrix. they're all tensors.
	cuz i dont gotta do that affine transform shit to read. only to write. to read i just texelFetch an ivec2, which can be generated in simple easy to optimize ways or loaded at runtime and i can jump pointer arithmetic n levels deep at each point depending on reading shared GPU mem.
	im gonna turn this into something like codeblocks in a massively multiplayer way, and i'm not giving up GPU flops for it but i am giving up some IO bandwidth between CPU vs GPU cuz of browser layers etc. But imagine u can call pure-functions on eachother in an ocean of builders. (but not codeblocks specificly im optimizing for DAG which has immutable forest of childs, like in wikibinator203's tree drag and drop).
	float32 (even with the +1 in first shader and -1 in last shader, to fix an optimizer bug built into the drivers or browser or hardware etc) can exactly do int25 and uint24, if ur careful not to overflow it, so u might need to multiply 2 int12s or something like that.
	
	Params of the Lamgl javascript function such as (bellPositions, camPos, horizon, etc). Those are not built in. Whatever code string goes in sv and sf (shaders) has some var names,
	and you pass tensors or float32arrays or numbers in the Lamgl call.
	When you pass tensors into Lamgl, that were returned by earlier calls of Lamgl (all immutable), that is pointers into GPU memory. It doesnt copy it back to CPU unless you tell it to, so its nearly as fast as native GPU code in some cases.
	Lamgl can do a few thousand sequential calls per second on a good gaming computer, so maybe you get 50 of them per video frame to build whatever you want. You can keep them around to use less often in sparse combos too. dont forget to free them.
	if u wanna double buffer, u can do so with each buffer state being immutable, using only 2 actual WebGLTexture's (Lamgl handles that, u dont gotta touch that low level detail) as long as you free the oldest of the 2 tensors then make its tensor replacement. same ptr into GPU.
	You read tensors by texelFetch or texture which is the only place WebGL is letting me store memory between GPU calls. You just expect the texture to be there if you write a variable for it in the shader code and give it as a param in Lamgl({...glVarName: tensorVal etc}). can mat4
	You have random-access to read all params including	blocks of GPU memory up to at least 16mB (some GL's have more). You read a vec4 (4 floats) at a (x,y) or i can make a function to take an int. You write up to 8 vec4s but only at 1 int/(x,y), 1 per output tensor.
	that is, you write up to 8 vec4's per GPU thread / gl_VertexID. That could potentially be millions of threads since WebGL is designed to run 1 GPU thread per pixel normally, and it can also do voxels and thats how u can random-access write but only 1 address written per thread.
	Lamgl was designed to use headless GL, no canvas in the dom tree. Canvas was added later by tensor.copyTo(canvasDomNode). Lamgl matrix multiplied before it could display pixels on screen. Its normal use is off screen, and whenever u want, pick any tensor and tensor.display().
	
	Among GPU APIs, its recommended: If WebGL falls, retreat to OpenCL.
	If OpenCL falls retreat to WebGPU. Join OpenCL to Tomcat by 1 JSP or servlet and my https://github.com/benrayfield/LazyCL at gaming-low-lag.
	The reason is WebGPU bans the http protocol except on localhost/file, which they use as a kill-switch by https cert revoke.
	If you just want to run a tomcat server real quick you dont need https, but WebGPU will be disabled in browsers who click into that tomcat.
	*/
	const vm = function(){}; //Proxy of this (Lamgl) can only be called as function if this is a function
	//VM = vm;
	
	const Todo = vm.Todo = str => { throw new Error(str || 'TODO'); };
	const Err = vm.Err = str => { throw new Error(str || '(Err with no message)'); };
	
	vm.opt = {
		//logGlvars: true, //test
		logGlvars: false, //normal
		//logGlvarsDetail: true, //test
		logGlvarsDetail: false, //normal
		//logShaderCodeEveryTime: true, //test
		logShaderCodeEveryTime: false, //normal
		logShadersFirstTime: false,
		
		//log_callGPU_time: true, //for testing whats making GPU slow 2026-2-11+
		log_callGPU_time: false, //normal
		//log_tensorGet_duration: true, //for testing
		log_tensorGet_duration: false, //normal
		
		log_do_cpuBouncesBallsOnEachotherPartlyRandomly: false,

		logGlFinishTiming: false, //normal
		//logGlFinishTiming: true, //test
	};

	vm.jsType = x => (ArrayBuffer.isView(x) ? x.constructor.name : typeof(x));

	//experimental for async compiling, so you can keep using existing compiled shaders
	//while another shader is compiling. May work or not. very experimental. 2026-7-21.
	//Pass {isSkipCompute:true} into Lamgl({...}) instead of using a global flag.
	//Debug data is intentionally kept separate from Lamgl's behavior and contains no functions.
	vm.debug = {
		call:{started:0,ended:0},
		callGPU:{started:0,ended:0},
		callGPUIsSkipComputeTrue:{started:0,ended:0},
		callGPUIsSkipComputeFalse:{started:0,ended:0},
		wrap:{started:0,ended:0},
		glFinish:{started:0,ended:0},
		shaderCompile:{started:0,ended:0},
		shaderCompileIsSkipComputeTrue:{started:0,ended:0},
		shaderCompileIsSkipComputeFalse:{started:0,ended:0},
		programLink:{started:0,ended:0},
		programLinkIsSkipComputeTrue:{started:0,ended:0},
		programLinkIsSkipComputeFalse:{started:0,ended:0},
		cacheHits:0,
		cacheMisses:0,
		cacheKeyCountHighWater:0
	};

	vm.call = (param,optionalSh)=>{
		//console.log('Lamgl called.');
		//if(typeof(param) == 'object'){
		let isSkipCompute = !!(param && typeof(param)=='object' && param.isSkipCompute);
		let ret = null;
		if(typeof(param) == 'string'){ //just testing some glsl code, 1 thread
			//see quadTest2SmallerUsingDefaultSvVersionAndPrecision for where this came from, modded that small test in Lamgl.doBasicTests/vm.doBasicTests
			//Examples:
			//Lamgl('42*2') returned 84
			//Lamgl('int(floatBitsToUint(1.))') returned 1065353216
			//Lamgl('uintBitsToFloat(floatBitsToUint(2.34))') returned 2.3399999141693115
			//Lamgl('sin(3.1415926535897932384626433832795/2.)') returned 1
			/*Lamgl(
				`out vec4 result;
				void main(){
					int y = int(gl_FragCoord.y)+77; //0..H-1
					int x = int(gl_FragCoord.x)+33; //0..W-1
					result = vec4(float(1000*y + x), 0., 0., 1.);
				}`
			).result.getAndFree() returned Float32Array(4)Â [77033, 0, 0, 1, buffer: ArrayBuffer(16), byteLength: 16, byteOffset: 0, length: 4, Symbol(Symbol.toStringTag): 'Float32Array']*/
			if(param.includes('void main()')){ //more complex kind
				return Lamgl({sh:[1,1,4], sf:param}); //put in height=1 width=1, use string as whole fragmentShader
			}else{ //simple expr like "2.+3.*sin(4.)"
				try{
					return Lamgl(
`out vec4 ret;
void main(){
	float retFloat = ${param};
	ret = vec4(retFloat,0.,0.,0.);
}`
					).ret.getAndFree()[0]; //get 1 float
				}catch(e){
					const msg = e && e.message ? e.message : ''+e;
					const convertsToFloat = msg.includes("to 'highp float'");
					if(convertsToFloat){
						console.log('Threw when tried to eval to float, so trying to eval to int.');
						try{
							return Lamgl.evalToInt(param);
						}catch(e2){
							console.log('Threw when tried to eval to int, so trying to eval to uint.');
							return Lamgl.evalToUint(param);
						}
					}else throw e;
				}
			}
		}
		//String expressions recurse into Lamgl above. Count only the terminal call
		//which takes exactly one of the callGPU or wrap paths.
		let debug = vm.debug;
		let isCallGPU = !!(param.sv || param.sf);
		let callKind = isCallGPU ? debug.callGPU : debug.wrap;
		let skipKind = isCallGPU ? (isSkipCompute ?
			debug.callGPUIsSkipComputeTrue : debug.callGPUIsSkipComputeFalse) : null;
		let shaderCompileKind = isSkipCompute ?
			debug.shaderCompileIsSkipComputeTrue : debug.shaderCompileIsSkipComputeFalse;
		let programLinkKind = isSkipCompute ?
			debug.programLinkIsSkipComputeTrue : debug.programLinkIsSkipComputeFalse;
		let shaderCompileStartedBefore = debug.shaderCompile.started;
		let shaderCompileKindStartedBefore = shaderCompileKind.started;
		let programLinkStartedBefore = debug.programLink.started;
		let programLinkKindStartedBefore = programLinkKind.started;
		let didGlFinish = false;
		debug.call.started++;
		callKind.started++;
		if(skipKind) skipKind.started++;
		if(isCallGPU){
			ret = vm.callGPU(param);
		}else{
			ret = vm.wrap(param,optionalSh);
		}
		if(vm.forceGlFinishAtEndOfEachLamglCall && !isSkipCompute){
			let timeFinishStart;
			if(Lamgl.opt.logGlFinishTiming) Lamgl.time();
			debug.glFinish.started++;
			vm.Gl().finish();
			didGlFinish = true;
			if(Lamgl.opt.logGlFinishTiming) console.log('START Lamgl.Gl().finish() seconds='+(Lamgl.time()-timeFinishStart));
		}
		//A unit is ended only when this outer Lamgl call reaches its normal return,
		//after gl.finish had the opportunity to run. isSkipCompute may mean driver
		//compilation continues after this JavaScript return.
		debug.shaderCompile.ended += debug.shaderCompile.started-shaderCompileStartedBefore;
		shaderCompileKind.ended += shaderCompileKind.started-shaderCompileKindStartedBefore;
		debug.programLink.ended += debug.programLink.started-programLinkStartedBefore;
		programLinkKind.ended += programLinkKind.started-programLinkKindStartedBefore;
		debug.call.ended++;
		callKind.ended++;
		if(skipKind) skipKind.ended++;
		if(didGlFinish) debug.glFinish.ended++;
		return ret;
	};

	vm.evalToInt = glslExpr=>{ //like Lamgl('2+3') returns 5
		let floatsFromGpu = Lamgl(
`out vec4 ret;
void main(){
	int retInt = ${glslExpr};
	ret = vec4(float(retInt&0xffff), float(retInt>>16), 0., 0.);
}`
		).ret.getAndFree();
		return Int32Array.of(((floatsFromGpu[1]&0xffff)<<16)|(floatsFromGpu[0]&0xffff))[0]; //retInt
	};

	vm.evalToUint = glslExpr=>{ //like Lamgl('floatBitsToUint(2.34)') returns todo what uint should it? is there roundoff? is this the same on all computers? should return some uint
		let floatsFromGpu = Lamgl(
`out vec4 ret;
void main(){
	uint retUint = ${glslExpr};
	ret = vec4(float(retUint&0xffffu), float(retUint>>16), 0., 0.);
}`
		).ret.getAndFree();
		return Uint32Array.of(((floatsFromGpu[1]&0xffff)<<16)|(floatsFromGpu[0]&0xffff))[0]; //retInt
	}
	
	//default vertex shader if you dont give sv and just give sf etc.
	vm.defaultSv =
`#version 300 es
precision highp float;
in vec2 XY; //in Lamgl, triggers quad/rectangle/twoTriangles geometry, if you use this instead of gl_ VertexID.
void main(){
	//no bootMain() in sv, only in sf
	gl_Position = vec4(XY, 0.0, 1.0);
}`;

	vm.addVersionEtcIfNeeded = glsl=>{
		if(!glsl.includes('#version ')){ //if you dont specify GLSL version (in sv andOr sf) it adds that
			//FIXME move this to add after version if u specify version but not precision
			if(!glsl.includes('precision')){ //if you dont specify precision it adds that
				glsl = 'precision highp float;\n'+glsl;
			}
			glsl = '#version 300 es\n'+glsl;
		}
		return glsl;
	};
	
	vm.newDepthMem=sh=>vm.gpuMallocMem(sh,"DEPTH_COMPONENT24")
	vm.copyAttachment=(src,dst)=>{
		if(src.sp!==dst.sp)Err("Mismatched pixel formats")
		const depth=src.sp==="DEPTH_COMPONENT24"
		const gl=vm.Gl(),[h,w]=src.sh,slot=depth?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0
		const read=gl.createFramebuffer(),draw=gl.createFramebuffer()
		try{
			gl.bindFramebuffer(gl.READ_FRAMEBUFFER,read)
			gl.framebufferTexture2D(gl.READ_FRAMEBUFFER,slot,gl.TEXTURE_2D,src.mut,0)
			if(depth)gl.readBuffer(gl.NONE)
			gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,draw)
			gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER,slot,gl.TEXTURE_2D,dst.mut,0)
			if(depth)gl.drawBuffers([gl.NONE])
			gl.blitFramebuffer(0,0,w,h,0,0,w,h,depth?gl.DEPTH_BUFFER_BIT:gl.COLOR_BUFFER_BIT,gl.NEAREST)
		}finally{
			gl.bindFramebuffer(gl.FRAMEBUFFER,null)
			gl.deleteFramebuffer(read)
			gl.deleteFramebuffer(draw)
		}
	}
	// 2026-8-31: Central Lamgl execution path: normalizes shaders, binds tensors and uniforms, selects cached programs/framebuffers, runs the draw, and returns output tensors. --GPT-5.6-sol-ultra
	vm.callGPU = map=>{
		let startTime = 0;
		if(vm.opt.log_callGPU_time){
			startTime = vm.time();
		}
		let isSkipCompute = !!map.isSkipCompute;
		let gl = vm.Gl();
		let parallelShaderCompileExt =
			(isSkipCompute && vm.isDoExperimentY2026M8D2_loadGlExtension_KHR_parallel_shader_compile) ?
			vm.glLoadExtension('KHR_parallel_shader_compile') : //warning makes incompatible with http at public URLs if Lamgl.isDoExperimentY2026M8D2_loadGlExtension_KHR_parallel_shader_compile
			null;
		let sv = map.sv || vm.defaultSv; //vertex shader code
		let sf = map.sf || '//FIXME no sf'; //fragment shader code
		sv = vm.addVersionEtcIfNeeded(sv);
		sf = vm.addVersionEtcIfNeeded(sf);
		if(sv != map.sv || sf != map.sf){
			map = {...map}; //dont modify param map
			map.sv = sv;
			map.sf = sf;
		}
		//If sc is true (or 1) then output to Lamgl.glCanv instead of a frameBuffer, by giving null frameBuffer.
		//There is only 1 canvas a WebGL2 instance can output to efficiently, and thats the canvas it was created from.
		//This is normally only used in Lamgl.Tensor.copyTo(Lamgl.glCanv) which is called by Lamgl.Tensor.display().
		let sc = !!map.sc;
		
		if(vm.opt.logShaderCodeEveryTime){
			console.log('sv='+sv);
			console.log('sf='+sf);
			console.log('sc='+sc);
		}
		
		let sh = map.sh; //[height, width, 4] or maybe [zSize, height, width, 4] etc
		/*
		//TODO zSize for 3d pics?
		let h = map.h; //height, unless map.n is a [] list like [height width 4] or [zSize height width 4] etc.
		let w = map.w; //width, unless that
		let q = map.q || 4; //floats per GPU thread (or maybe per texture?)
		let sh = map.sh || [h, w, q]; //shape of tensor
		//in case there is zSize or what should it be called?
		if(!h) h = sh[n.length-3];
		if(!w) w = sh[n.length-2];
		if(!q) w = sh[n.length-1];
		*/
		
		/*GPT5.6SolExtraHighInCodex_said{{
		A WebGLProgram is determined by its normalized vertex/fragment sources, not
		by the output tensor shape. Shape remains in cacheKeySuffix for resources
		whose allocation depends on it. Shader creation is inside the program-cache
		miss callback, so a source-pair hit also skips compile/link for a new shape.
		}}*/
		let programCacheKeySuffix = '_SV['+sv+']_SF['+sf+']';
		let cacheKeySuffix = programCacheKeySuffix+'_SH['+vm.Str(sh)+']';
		
		let glvars = vm.glvars(map);
		const depth=glvars.some(v=>v.name==="depth")?null:map.depth
		const instances=glvars.some(v=>v.name==="instances")?undefined:map.instances
		if(instances!==undefined&&(!Number.isInteger(instances)||instances<0||instances>0x7fffffff||sv===vm.defaultSv))Err("Invalid instance count or missing custom sv")
		if(depth&&sc)Err("depth requires tensor outputs")
		const attachments=new Set()
		function validate(t,channels,sp){
			if(!t)return
			if(!(t instanceof vm.Tensor)||!t.mem||t.fr<1||t.sp!==sp||t.mem.sp!==sp||t.sh.length!==3||t.sh[0]!==sh[0]||t.sh[1]!==sh[1]||t.sh[2]!==channels)Err("Mismatched or expired output tensor")
			if(attachments.has(t))Err("Each output attachment must be distinct")
			attachments.add(t)
		}
		if(depth&&depth!==true)validate(depth,1,"DEPTH_COMPONENT24")
		for(const v of glvars)if(v.isOut())validate(map[v.name],4,"RGBA32F")
		if(vm.opt.logGlvars && !vm.opt.logGlvarsDetail) console.log('glvars=[[['+glvars.join('\n')+']]]');
		if(vm.opt.logGlvarsDetail) console.log(
			'<<<\nmap.sf='+map.sf+'\nglvars=[[['+glvars.map(x=>(x+' ('+map[x.shaderType].substring(x.charPtrFrom,x.charPtrTo)+')')).join('\n')+']]]\n>>>');
		
		// â”€â”€ geometry auto-detect: if shader declares â€œin vec2 XY;â€ draw a quad
		//const hasXYAttr = glvars.some(v=>(v.memType==='in' && v.name==='XY' && v.glType.startsWith('vec2')));
		//
		//If hasXYAttr, then do 2 triangles to fill height x width, else only use gl_VertexID (tho can use both),
		//and it will come in the usual gl screen coordinates of x and y each range -1 to 1.
		const hasXYAttr = glvars.some(v=>(v.memType=='in' && v.name=='XY' && v.glType=='vec2'));
		const has_gl_VertexID = sv.includes('gl_VertexID'); //FIXME parse it better like what if its "int not_gl_VertexID".
		//No, cant do this, cuz gl_VertexID is with TRIANGLES not POINTS so theres too few of them: Allow this 2025-7-13+ cuz of using XY and VarGradientGL at same time.
		if(hasXYAttr && has_gl_VertexID){
			Err('hasXYAttr && has_gl_VertexID, but if you do that youll only get the corners of the 2 triangles forming a rectangle, not the every pixel in that rectangle you were expecting, sv['+sv+']');
		}
		if(!hasXYAttr && !has_gl_VertexID){
			console.log('Youre probably just testing simple stuff in 1 GPU thread. !hasXYAttr && !has_gl_VertexID. You normally do one or the other. Add "in vec2 XY;" for 2 triangles covering the rectangle heightXwidth, or use gl_VertexID (an int) in sv aka vertex shader code string. sv['+sv+']');
		}
		
		//If a memsIn's Tensor has fr/free of 1, then it uses an optimization of
		//its WebGLTexture being both in and out (in memsIn and memsOut)
		//since its, kind of in this higher level, garbage collected and reused at once,
		//based on that Tensor is immutable and Mem/WebGLTexture is mutable.
		//During this, mem.tensor should be null, and at end, create new Tensor(mem)
		//for each memsOut. Creating a tensor just wraps the Mem, doesnt copy contents,
		//and is still backed by GPU memory.
		let memsIn = []; //contains nulls where u dont use them
		let memsOut = []; //contains nulls where u dont use them
		//for each index in mems*, memsIn or memsOut or both have it.
		
		let uniformsIn = []; //undefined except at primitive uniforms
		
		let tensorsToDecrementFreeAtEnd = [];
		
		//let pendingRewrap = [];	//{mem, outIndex}. Only used for doSharedTextureOptimization.
		
		for(let i=0; i<glvars.length; i++){
			let glvar = glvars[i];
			let isIn = glvar.isIn(), isInTex = glvar.isInTex(), isOut = glvar.isOut();
			//console.log('glvars looping, glvars['+i+']='+glvar+' isIn='+isIn+' isInTex='+isInTex+' isOut='+isOut);
			let tensorIn = null;
			if(isIn){
				if(isOut) Err('Cant be both in and out: '+glvar);
				//console.log('START isIn, glvar='+glvar);
				if(isInTex){
					tensorIn = map[glvar.name];
					if(!tensorIn) Err('No tensorIn for '+glvar);
					tensorsToDecrementFreeAtEnd.push(tensorIn);
					memsIn[i] = tensorIn.mem; //read-only and immutable
					//console.log('END isIn, glvar='+glvar+', memsIn['+i+'] = '+tensorIn+' of name '+glvar.name+' texture='+ tensorIn.mem.mut);
				}else if(hasXYAttr && glvar.name=='XY'){
					//the var of hasXYAttr. Do nothing here, just log it. Set it later by 2 triangles.
					//console.log(`END isIn (vertex attr)	${glvar.name}	â€“ no uniform upload cuz is an in.`);
				}else{ //uniformsIn
					let val = map[glvar.name];
					if(val === undefined){
						Err('No uniform value for '+glvar.name);
					}
					/* -----------------------------------------------------------------
						Promote plain JS lists â†’ typed arrays exactly once, picking the
						right element type from the GLSL declaration.
						float / vec* / mat*	â†’ Float32Array
						int/ivec*		 â†’ Int32Array
						uint/uvec*		â†’ Int32Array	 (WebGL has no Uint32Uniform)
						-----------------------------------------------------------------
					*/
					if(Array.isArray(val)){
						const t = glvar.glType;	 // e.g. "float", "vec3", "int", â€¦
						if(t === 'float' || t.startsWith('vec') || t.startsWith('mat')){
							//val = new Float32Array(val);
							val = new Float32Array(val);
						}else if(t === 'int'	|| t.startsWith('ivec') ||
								t === 'uint' || t.startsWith('uvec')){
							val = new Int32Array(val);
						}else{
							Err('Donâ€™t know how to promote list for '+t+' '+glvar.name);
						}
					}
					uniformsIn[i] = val; //remember for later
					//console.log('END isIn, primitive uniform glvar.name='+glvar.name+' jsType_val='+Lamgl.jsType(val)+' val='+val);
				}
			}else if(!isOut)Err("Invalid input/output "+glvar)
		}
		// Link before consuming any tensors. Depth uses one extra slot after all colors.
		const program=vm.cache('program'+programCacheKeySuffix,makeProgram)
		const slots=sc?0:glvars.length+Number(!!depth)
		for(let i=0;i<slots;i++){
			const isDepth=i===glvars.length,glvar=glvars[i]
			if(isDepth||glvar.isOut()){ //isOut
				const sh=isDepth?[map.sh[0],map.sh[1],1]:map.sh
				const sp=isDepth?"DEPTH_COMPONENT24":"RGBA32F"
				//console.log('START isOut, glvar='+glvar);
				
				
				//Cant do it as "const canReuseTexture = firstStateTensor.fr === 1;" cuz requires checking if
				//firstStateTensor exists cuz its an optional param. for each output, it optionally is also a param
				//for the starting state of the output memory, which gl_Position can sparsely write on top of.
				const firstStateTensor=isDepth?(depth===true?null:depth):map[glvar.name] //if this doesnt exist, start with an empty state.
				//the optimization this whole LamGL software is based on,
				//that allows it to be completely stateless/immutable Tensors
				//that share and reuse GPU memory without copying back to CPU
				//except as needed after 1 or many GPU calls.
				let doSharedTextureOptimization = false;
				//console.log('doSharedTextureOptimization='+doSharedTextureOptimization);
				if(firstStateTensor){
					//console.log('isOut: map.'+glvar.name+' exists so using it as the starting state (firstStateTensor) of that texture/GPUMemory. If its .fr/free is 1, will do the optimization to reuse that texture, else will copy it first.');
					doSharedTextureOptimization=firstStateTensor.fr===1&&!memsIn.includes(firstStateTensor.mem)
					//TODO firstStateTensor.useFree() at end. cant free it yet.
				}
				
				/*if(firstStateTensor && doSharedTextureOptimization){ //use 1 texture as if it was 2
					firstStateTensor.tensor = null;
					memsOut[i] = firstStateTensor.mem;
				}else if(firstStateTensor){ //use 2 textures, copy-on-write
					tensorsToDecrementFreeAtEnd.push(firstStateTensor);
					memsOut[i] = firstStateTensor.copy().mem;
				}else{ //no firstStateTensor, start with empty memory
					memsOut[i] = vm.gpuMalloc(map.sh); // assumes `map.sh` is the desired shape
				}*/
				
				if(firstStateTensor){
					if(doSharedTextureOptimization){
						//garbage collect immutable tensor so can reuse texture/mem
						//firstStateTensor.tensor = null;
						//memsOut[i] = firstStateTensor.mem;
						//console.log('yes firstStateTensor, doSharedTextureOptimization=TRUE, memsOut['+i+'] = '+firstStateTensor+' of name '+glvar.name);
						
						//Detach the old tensor from its Mem
						let mem = firstStateTensor.mem;
						//Since tensor is (used as) immutable, remove tensor now and
						//create another one wrapping this same Mem at end of callGPU.
						//Mem is never modified while mem.tensor is nonnull.
						mem.tensor = null;
						firstStateTensor.mem = null;
						firstStateTensor.fr = 0; //This is the only place we dont garbcol it back to the pool, cuz mem is being used here still.
					
						//Remember we must re-wrap this Mem later
						//dont need this cuz as an output texture it will happen: pendingRewrap.push({mem, outIndex: i});
						
						//FBO attachment uses the raw Mem
						memsOut[i] = mem;
					}else{
						//TODO 2025-10-13 theres no tensor.copy() func so this never worked, always used doSharedTextureOptimization
						//until now (broke when tried to use it recently in LamglNBody.html).
					
						//firstStateTensor.fr is big enuf its not garbage collected,
						//so this (after copy) is the last we use it in this call of callGPU.
						//Instead, we copy it to another texture/mem and use that as output,
						//including that its a mutable texture during writing it,
						//as it has its previous contents and wherever gl_Position
						//sparsely writes voxels over it.
						//Each vertex/GPUThread can choose 1 address (ivec2 or ivec3
						//depending on if its a 2d or 3d texture),
						//and write 1-8 vec4s there, 1 vec4 written to each output texture,
						//and gl has a limit of at most 8 output textures (normally just 1).
						//firstStateTensor.useFree(); //decrement firstStateTensor.fr
						tensorsToDecrementFreeAtEnd.push(firstStateTensor);
						//new GPU mem. starts with high .fr
						memsOut[i]=vm.gpuMallocMem(sh,sp)
						vm.copyAttachment(firstStateTensor.mem,memsOut[i])
						//console.log('yes firstStateTensor, doSharedTextureOptimization=FALSE, memsOut['+i+'] = COPY '+firstStateTensor+' of name '+glvar.name);
					}
				}else{
					memsOut[i] = vm.gpuMallocMem(sh,sp);
					//console.log('no firstStateTensor, memsOut['+i+'] = COPY '+firstStateTensor+' of name '+glvar.name);
					if(memsOut[i].tensor) Err('gpuMallocMem gave Mem with a tensor');
				}
				
				/*
				Todo('there might be 3 cases, do optimization, dont do optimization, where there is .fr>1 so still gotta copy, and where there is .fr==1 so reuse it (the optimization). some combo of those');
				if(doSharedTextureOptimization){ //use 1 texture as if it was 2
					Todo('this might be wrong, check [there might be 3 cases]');
					//garbage collect immutable tensor so can reuse texture/mem
					firstStateTensor.tensor = null;
					memsOut[i] = firstStateTensor.mem;
				}else{ //use 2 textures, copy-on-write
					Todo('this might be wrong, check [there might be 3 cases]');
					//firstStateTensor.fr is big enuf its not garbage collected,
					//so this (after copy) is the last we use it in this call of callGPU.
					//Instead, we copy it to another texture/mem and use that as output,
					//including that its a mutable texture during writing it,
					//as it has its previous contents and wherever gl_Position
					//sparsely writes voxels over it.
					//Each vertex/GPUThread can choose 1 address (ivec2 or ivec3
					//depending on if its a 2d or 3d texture),
					//and write 1-8 vec4s there, 1 vec4 written to each output texture,
					//and gl has a limit of at most 8 output textures (normally just 1).
					//firstStateTensor.useFree(); //decrement firstStateTensor.fr
					tensorsToDecrementFreeAtEnd.push(firstStateTensor);
					//new GPU mem. starts with high .fr
					memsOut[i] = firstStateTensor.copy().mem;
				}
				*/
				
				//console.log('END isOut, glvar='+glvar+', memsOut['+i+'] = Tensor '+glvar.name+', GPU texture ='+memsOut[i].mut);
			}
		}
		//console.log('Got '+memsIn.filter(x=>!!x).length+' ins and '+memsOut.filter(x=>!!x).length+' outs, excluding nulls/undefineds in memsIn and memsOut lists.');
		//Todo();
		
		//todo remove this double loop. also, does doSharedTextureOptimization allow them to be both in and out in some cases?
		//console.log('--- Checking input/output GPU memory overlap ---');
		for(let i=0;vm.opt.logGlvarsDetail&&i<memsIn.length;i++){
			const memIn = memsIn[i];
			if (!memIn) continue;
			for (let j = 0; j < memsOut.length; j++) {
				const memOut = memsOut[j];
				if (!memOut) continue;
				if (memIn.mut === memOut.mut) {
					console.warn(`ERR, âš ï¸ memsIn[${i}] and memsOut[${j}] share the SAME WebGLTexture!`, memIn.mut);
				}else{
					//console.warn(`OK memsIn[${i}] and memsOut[${j}]`);
				}
			}
		}
		//console.log('--- End check ---');

		
		function makeProgram(){
			if(isSkipCompute){
				console.log('Lamgl isSkipCompute program.');
			}
			let vertexShader = vm.cache('vertexShader'+cacheKeySuffix, function(){
				sv = vm.preprocessShaderString(sv); //add line numbers etc
				let v = gl.createShader(gl.VERTEX_SHADER);
				gl.shaderSource(v, sv);
				vm.debug.shaderCompile.started++;
				(isSkipCompute ? vm.debug.shaderCompileIsSkipComputeTrue :
					vm.debug.shaderCompileIsSkipComputeFalse).started++;
				gl.compileShader(v);
				if(!isSkipCompute && !gl.getShaderParameter(v, gl.COMPILE_STATUS)){
					throw new Error(gl.getShaderInfoLog(v)+'\n\nVERTEXSHADERCODE:\n'+sv);
				}
				return v;
			});
			if(vm.opt.logShadersFirstTime) console.log('vertexShader='+vertexShader);
			let fragmentShader = vm.cache('fragmentShader'+cacheKeySuffix, function(){
				sf = vm.preprocessShaderString(sf); //add line numbers etc
				const f = gl.createShader(gl.FRAGMENT_SHADER);
				gl.shaderSource(f, sf);
				vm.debug.shaderCompile.started++;
				(isSkipCompute ? vm.debug.shaderCompileIsSkipComputeTrue :
					vm.debug.shaderCompileIsSkipComputeFalse).started++;
				gl.compileShader(f);
				if(!isSkipCompute && !gl.getShaderParameter(f, gl.COMPILE_STATUS)){
					let s = 'FRAGMENTSHADERCODE:\n'+sf;
					console.log(s);
					let sShort = (s.length > 2000) ? (s.substring(0,2000)+'... (see FRAGMENTSHADERCODE above for whole thing)') : s;
					throw new Error(gl.getShaderInfoLog(f)+'\n\n'+sShort);
				}
				return f;
			});
			if(vm.opt.logShadersFirstTime){
				console.log('fragmentShader='+fragmentShader);
				console.log('sf/fragmentShader='+sf);
			}
			const p = gl.createProgram();
			gl.attachShader(p, vertexShader);
			gl.attachShader(p, fragmentShader);
			vm.debug.programLink.started++;
			(isSkipCompute ? vm.debug.programLinkIsSkipComputeTrue :
				vm.debug.programLinkIsSkipComputeFalse).started++;
			gl.linkProgram(p);
			if(vm.opt.logShadersFirstTime) console.log('skip_gl_getProgramParameter_LINK_STATUS='+vm.skip_gl_getProgramParameter_LINK_STATUS);
			if(!isSkipCompute && !vm.skip_gl_getProgramParameter_LINK_STATUS && !gl.getProgramParameter(p, gl.LINK_STATUS)){
				Err(gl.getProgramInfoLog(p));
			}
			return p;
		}
		//console.log('program='+program);
		
	
		
		let ret = {};
		if(depth)ret.depth=new vm.Tensor(memsOut.pop())

		/*GPT5.6SolExtraHighInCodex_said{{
		Experimental compile-only path: it returns output storage without issuing
		the requested draw. The returned Tensor is therefore not proof that a new
		answer exists and must not be treated as an ordinary completed result.
		}}*/
		if(isSkipCompute){ //FIXME is this gonna interfere with garbcol tensor.fr doSharedTextureOptimization etc?
			for(let i=0;i<glvars.length;i++){
				if(glvars[i].isOut() && memsOut[i]){
					let t = memsOut[i].tensor || new vm.Tensor(memsOut[i]);
					memsOut[i].tensor = t;
					ret[glvars[i].name] = t;
				}
			}
			for(let tensor of tensorsToDecrementFreeAtEnd){
				tensor.useFree();
			}
			console.log('Lamgl {isSkipCompute:true} returning early. You should call this again later after your best estimate of is it done compiling. KHR_parallel_shader_compile load state is in Lamgl.glExtensions.KHR_parallel_shader_compile. parallelShaderCompileExt='+parallelShaderCompileExt+'. These compile times are 0.01-2 seconds.');
			return ret;
		}
		
		//nTextures are outputs, not inputs. 1-8 textures of float or vec4 per pixel each.
		
		/*if(nTextures.length > 1){
			//Specify the draw buffers for multiple render targets
			const attachments = nTextures.map((_, index) => gl.COLOR_ATTACHMENT0 + index);
			gl.drawBuffers(attachments);
		}*/
		let texturesOut = [];
		if(sc){
			//console.log('Skipping for(let mem of memsOut) if(mem) texturesOut.push(mem.mut); cuz sc aka output to the canvas that created this GL aka null frameBuffer');
		}else{
			for(let mem of memsOut) if(mem) texturesOut.push(mem.mut);
		}
		
		//vm.cacheFramebuffer = true;
		vm.cacheFramebuffer = false;
		//console.log('vm.cacheFramebuffer='+vm.cacheFramebuffer);
		
		let frameBuffer = null;
		if(!sc){
			let frameBufferMaker = function(){
				const f = gl.createFramebuffer();
				gl.bindFramebuffer(gl.FRAMEBUFFER, f);
				for(let i=0; i<texturesOut.length; i++){
					gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0+i, gl.TEXTURE_2D, texturesOut[i], 0);
				}
				return f;
			};
			frameBuffer = vm.cacheFramebuffer ?
				vm.cache('frameBuffer'+cacheKeySuffix, frameBufferMaker)
				: frameBufferMaker();
		}
		
				
		gl.bindFramebuffer(gl.FRAMEBUFFER, frameBuffer); //frameBuffer is null if sc
		//gl.clearColor(0, 0, 0, 0);
		//gl.clear(gl.COLOR_BUFFER_BIT);
		//FIXME sh.length-4 is zSize in 3d texture. should i reverse this?
		let height = sh[sh.length-3], width = sh[sh.length-2], floatsPerPixel = sh[sh.length-1];
		gl.viewport(0, 0, width, height);
		gl.useProgram(program);
		
		if(texturesOut.length){
			const attachments = texturesOut.map((_,i)=>(gl.COLOR_ATTACHMENT0+i));
			//console.log('Calling gl.drawBuffers');
			gl.drawBuffers(attachments); 
			//gl.drawBuffers(texturesOut);
		}
		if(ret.depth){
			gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,ret.depth.mem.mut,0)
			gl.enable(gl.DEPTH_TEST)
			gl.depthFunc(gl.LESS)
			gl.depthMask(true)
			if(depth===true){
				gl.clearDepth(1)
				gl.clear(gl.DEPTH_BUFFER_BIT)
			}
		}
		
		
		// === Bind sampler2D uniforms ===
		let nextTextureUnit = 0;
		for (let i = 0; i < glvars.length; i++) {
			const glvar = glvars[i];
			if (!glvar.isInTex()) continue;	// only bind texture inputs

			const mem = memsIn[i];
			if (!mem) continue;

			gl.activeTexture(gl.TEXTURE0 + nextTextureUnit);
			gl.bindTexture(gl.TEXTURE_2D, mem.mut);

			const loc = gl.getUniformLocation(program, glvar.name);
			if (loc !== null) {
				gl.uniform1i(loc, nextTextureUnit);
			}
			nextTextureUnit++;
		}


		// --- bind primitive uniforms ---------------------------------------
		for(let i=0; i<glvars.length; i++){ //added 2025-6-21
			let val = uniformsIn[i];
			if (val === undefined) continue;			 // not a uniform
			//console.log('uniformsIn doing gl.uniform* to set value, glvars['+i+']='+glvars[i]+', val='+val);
			//let loc = gl.getUniformLocation(program, glvars[i].name);
			// first try plain name, then the "[0]" form required for arrays
			let loc = gl.getUniformLocation(program, glvars[i].name) //normal
				|| gl.getUniformLocation(program, glvars[i].name+'[0]'); //GPT thought this [0] should be here. probably dont need it
			if(loc === null) continue; //may have been removed by removeGlvarsThatJustCopyFromSvToSf, or could just be missing?
			//Accept number, Array, or Float32Array
			if (typeof val === 'number'){
				//gl.uniform1f(loc, val);
				let glType = glvars[i].glType;
				if(glType == 'float'){
					gl.uniform1f(loc, val);
				}else if(glType == 'int'){
					gl.uniform1i(loc, val);
				}else Err('Expected float or int but got glType='+glType);
			}else if(val instanceof Float32Array || Array.isArray(val)){
				const buf = (val instanceof Float32Array) ? val : new Float32Array(val);
				switch (glvars[i].glType){
					case 'float': gl.uniform1fv(loc, buf); break;
					case 'vec2':	gl.uniform2fv(loc, buf); break;
					case 'vec3':	gl.uniform3fv(loc, buf); break;
					case 'vec4':	gl.uniform4fv(loc, buf); break;
					default:
						Err('Unsupported uniform type '+glvars[i].glType+' for '+glvars[i].name);
				}
			}else if(val instanceof Int32Array){
				//2026-89-21-415pET+: Integer uniform arrays are needed for compact per-shard loop sizes.
				switch (glvars[i].glType){
					case 'int': gl.uniform1iv(loc,val); break;
					case 'ivec2': gl.uniform2iv(loc,val); break;
					case 'ivec3': gl.uniform3iv(loc,val); break;
					case 'ivec4': gl.uniform4iv(loc,val); break;
					default:
						Err('Unsupported integer uniform type '+glvars[i].glType+' for '+glvars[i].name);
				}
				/*switch (val.length){
					case 1:
						gl.uniform1f(loc, val[0]);
					break;case 2:
						gl.uniform2fv(loc, val);
					break;case 3:
						gl.uniform3fv(loc, val);
					break;case 4:
						gl.uniform4fv(loc, val);
					break;default:
						Err('Unsupported uniform length for '+glvars[i].name+'. TODO arrays, but u will have a limit of about 4k total uniforms in vertex shader and 1k in fragment shader.');
				}*/
			}else if(val instanceof vm.Tensor){
				Err('Cant give a Lamgl.Tensor for value of a gl uniform. Use tensor.get() to get Float32Array from it if its floats or vec4s for example. The reason this does not automatically call .get() is you should not accidentally copy from GPU to CPU cuz its slow. val='+val);
			}else{ //TODO ivec2 ivec3 ivec4
				Err('Unsupported uniform type['+Lamgl.jsType(val)+'] for '+glvars[i].name);
			}
		}

		
		
		if(instances!==undefined)gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,instances)
		else if(hasXYAttr){ //2 triangles filling rectangle, use "in vec2 XY;"
			//console.log('Lamgl doing 2 triangles: in vec2 XY;');
			//lazy-create and cache a full-screen quad VBO (6 vertices)
			const quadBuf = vm.cache('lamgl_quadVBO', () => {
				const q = gl.createBuffer();
				gl.bindBuffer(gl.ARRAY_BUFFER, q);
				gl.bufferData(
					gl.ARRAY_BUFFER,
					new Float32Array([
						-1,-1,	 1,-1,	-1, 1,
						-1, 1,	 1,-1,	 1, 1,
					]),
					gl.STATIC_DRAW
				);
				return q;
			});
			//hook the XY attribute of *this* program to that VBO
			const locXY = gl.getAttribLocation(program, 'XY');
			if (locXY !== -1) {
				gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
				gl.enableVertexAttribArray(locXY);
				gl.vertexAttribPointer(locXY, 2, gl.FLOAT, false, 0, 0);
			}
			//rasterise the quad
			gl.drawArrays(gl.TRIANGLES, 0, 6);
			//leave no attribs enabled for later POINTS calls
			if (locXY !== -1) gl.disableVertexAttribArray(locXY);
		}else{ //gl_VertexID
			//console.log('Lamgl doing points as gl_VertexID.');
			//=== run shader for every pixel/voxel using gl_VertexID ===
			/*let numVerts = 1;
			for(let d = 0; d < sh.length - 1; d++){	 // multiply all dims except the last (==4)
				numVerts *= sh[d];
			}
			gl.drawArrays(gl.POINTS, 0, numVerts);	// no VBO needed â€“ gl_VertexID drives the math
			*/
			let numVerts = Lamgl.mapToNumVerts(map); //this should fix bug bellsackBugSparsePointsDoesSameNumberOfGpuThreadsAsXYDense 2025-12-15+ in theory.
			//console.log('gl_VertexID sparse (not "in vec2 XY;" dense) numVerts='+numVerts);
			gl.drawArrays(gl.POINTS, 0, numVerts);	// no VBO needed â€“ gl_VertexID drives the math
		}

		if(ret.depth)gl.disable(gl.DEPTH_TEST)
		//=== wrap each output Mem in an immutable Tensor and expose it ===
		for(let i=0; i<glvars.length; i++){
			if(glvars[i].isOut() && memsOut[i]){
				let t = memsOut[i].tensor || new vm.Tensor(memsOut[i]);
				memsOut[i].tensor = t;			// back-link for texture pooling
				ret[glvars[i].name] = t;			// e.g. ret.result
			}
		}
		
		//unbind input textures that were binded in the loop
		//containing "if (!glvar.isInTex()) continue;	// only bind texture inputs"
		for (let i = 0; i < nextTextureUnit; i++){
			gl.activeTexture(gl.TEXTURE0 + i);
			gl.bindTexture(gl.TEXTURE_2D, null); //this was here 2025-6-21 for long time
			//gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, null, 0); //new 2025-6-21
		}
		if(frameBuffer){ //new 2025-6-21
			for(let i=0; i<texturesOut.length; i++){
				gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0+i, gl.TEXTURE_2D, null, 0); //detach
			}
		}
		// === Unbind frameBuffer output ===
		gl.bindFramebuffer(gl.FRAMEBUFFER, null);
		if(frameBuffer&&!vm.cacheFramebuffer)gl.deleteFramebuffer(frameBuffer)
		// === Optional: reset active texture to 0 for consistency ===
		gl.activeTexture(gl.TEXTURE0);
		gl.useProgram(null);
		gl.bindVertexArray(null); //even tho its not using a vertex array
		
		/*Dont need this cuz "let t = memsOut[i].tensor || new vm.Tensor(memsOut[i]);" already does it cuz its an output mem.
		//create another tensor wrapping the modified Mem from doSharedTextureOptimization,
		//for every tensor/Mem that is both an input/param and output/return at once,
		//without having put that Mem back into the pool.
		for(let item of pendingRewrap){
			memsOut[item.outIndex] = new vm.Tensor(item.mem); //tensor.fr is defaultFr which is big
		}*/
		
		for(let tensor of tensorsToDecrementFreeAtEnd){
			//decrement tensor.fr and if its 0 return its texture/mem to pool
			tensor.useFree();
		}
		
		if(vm.opt.log_callGPU_time){
			let duration = vm.time()-startTime;
			console.log('Lamgl log_callGPU_time '+duration);
		}
		
		return ret;
	};
	
	vm.preprocessShaderString = code=>{
		return vm.addLineNumbers(code);
	};
	
	//This is for lines like "out vec4 result; //comment".
	//TODO handle lines that declare multiple gl vars by comma? or just throw if find that? Cuz as of 2026-1-15 its
	//likely throwing a more confusing error when that happens, that it doesnt know about some of those gl vars.
	//
	//TODO? eltype (glType? todo look in debugger) is element type, like 'vec4' or 'float' or 'int',
	//regardless of its an array/texture vs one primitive.
	//sh is [] if not an array, or [arraySize] or [outerSize, innerSize], etc.
	vm.GLVar = function(memType, glType, sh, name, charPtrFrom, charPtrTo, shaderType){
		this.memType = memType; //'out' or 'in' or 'uniform' or '
		this.glType = glType; //'vec4' or 'float' or 'int' or 'sampler2D' etc.
		this.sh = sh; //TODO better comments about this cuz its confusing as tensor.sh is always [height,width,4] and possibly future upgrade to 3d textures [zSize,height,width,4] later?
		this.name = name; //GLSL variable name. 'result' in 'out vec4 result; //comment' for example.
		this.charPtrFrom = charPtrFrom; //inclusive, range of the shader code string
		this.charPtrTo = charPtrTo; //exclusive
		this.shaderType = shaderType; //'sv' or 'sf' etc.
	};
	
	vm.GLVar.prototype.isIn = function(){
		// Treat uniforms and varying inputs (from vertex shader) as inputs
		return this.memType === 'uniform' || this.memType === 'in';
	};

	vm.GLVar.prototype.isInTex = function(){
		// A sampler2D, samplerCube, etc., in a uniform is a texture input
		return this.memType === 'uniform' && this.glType.startsWith('sampler');
	};

	vm.GLVar.prototype.isOutTex = function(){
		// Fragment outputs (out vec4 ...) are the only texture outputs
		return this.memType === 'out';
	};

	vm.GLVar.prototype.isOut = function(){
		// Alias to isOutTex for now, but leaves room to generalize later
		return this.isOutTex();
	};

	
	vm.GLVar.prototype.toString = function(){
		return '[GLVar memType='+this.memType+' glType='+this.glType+' sh='+vm.Str(this.sh)+' name='+this.name+' charPtrFrom='+this.charPtrFrom+' charPtrTo='+this.charPtrTo+' shaderType='+this.shaderType+']';
	};
	
	//Returns a list of glvars excluding those that are out from sv and in to sf of the same name and type,
	//which are only used to copy between the 2 shaders and are not inputs/outputs of the Lamgl call.
	vm.removeGlvarsThatJustCopyFromSvToSf = function(glvars) {
		const buckets = {};
		const toRemove = new Set();

		for (let i = 0; i < glvars.length; i++) {
			const v = glvars[i];
			const key = v.name + '|' + v.glType;
			let bucket = buckets[key] || (buckets[key] = []);
			//bucket.push({ idx: i, v: v });
			bucket.push(v);
		}

		for (let key in buckets) {
			const list = buckets[key];
			if (list.length === 2) {
				const [a, b] = list;
				if (
					(a.memType === 'out' && a.shaderType === 'sv' &&
					 b.memType === 'in'	&& b.shaderType === 'sf') ||
					(b.memType === 'out' && b.shaderType === 'sv' &&
					 a.memType === 'in'	&& a.shaderType === 'sf')
				) {
					//toRemove.add(a.idx);
					//toRemove.add(b.idx);
					toRemove.add(a);
					toRemove.add(b);
				}
			}
		}

		//console.log('removeGlvarsThatJustCopyFromSvToSf removing '+toRemove.size+' glvars:\n'+[...toRemove].join('\n'));
		return glvars.filter(v=>!toRemove.has(v));
	};

	
	//returns [] list of GLVar's in the order they should be used (order text occurs sequentially of first occurrence of each, todo verify 2026-7-29) in gl. Call this as Lamgl.glvars(paramUrAboutToUseInLamgl);
	//map.sv is string of vertex shader code, sf fragement shader,
	//(todo if one of those is not given use or generate some default? (update: there is a default sv, what var name?)).
	// 2026-8-31: Lightweight declaration scanner used to infer Lamgl bindings from shader source; it is intentionally not a complete GLSL parser. --GPT-5.6-sol-ultra
	vm.glvars = map=>{
		const glvars = [];
		
		const parseShaderVars = (shaderSrc, shaderType)=>{
			let charPtr = 0;							// running offset into shaderSrc
			const lines	= shaderSrc.split('\n');

			for(const raw of lines){
				const lineStart = charPtr;			// â† position of this line in the full source
				const line		= raw.trim();

				// ----- skip comments ------------------------------------------------
				if(line.startsWith('//')){
					charPtr += raw.length + 1;		// still count the line + '\n'
					continue;
				}

				// ---------- uniform -------------------------------------------------
				let m = line.match(/^uniform\s+(\w+)\s+([A-Za-z_]\w*)\s*(?:\[\s*(\d*)\s*\])?\s*;/);
				if (m) {
					const from = lineStart + raw.indexOf(m[0]);
					const to	 = from		+ m[0].length;

					const asz = m[3] ? parseInt(m[3], 10) : null;
					glvars.push(new vm.GLVar(
						'uniform', m[1], asz ? [asz] : [], m[2],
						from, to, shaderType
					));
					charPtr += raw.length + 1;		// âœ… advance before next loop
					continue;
				}

				// ---------- in / out -----------------------------------------------
				m = line.match(/^(in|out)\s+(\w+)\s+([A-Za-z_]\w*)\s*(?:\[\s*(\d*)\s*\])?\s*;/);
				if (m) {
					const from = lineStart + raw.indexOf(m[0]);
					const to	 = from		+ m[0].length;

					const asz = m[4] ? parseInt(m[4], 10) : null;
					glvars.push(new vm.GLVar(
						m[1], m[2], asz ? [asz] : [], m[3],
						from, to, shaderType
					));
					charPtr += raw.length + 1;
					continue;
				}

				// ---------- layout(...) out ----------------------------------------
				m = line.match(/^layout\s*\(.*?\)\s*out\s+(\w+)\s+([A-Za-z_]\w*)\s*(?:\[\s*(\d*)\s*\])?\s*;/);
				if (m) {
					const from = lineStart + raw.indexOf(m[0]);
					const to	 = from		+ m[0].length;

					const asz = m[3] ? parseInt(m[3], 10) : null;
					glvars.push(new vm.GLVar(
						'out', m[1], asz ? [asz] : [], m[2],
						from, to, shaderType
					));
					charPtr += raw.length + 1;
					continue;
				}

				// ---------- no match on this line -----------------------------------
				charPtr += raw.length + 1;
			}
		};

		if (map.sv) parseShaderVars(map.sv, 'sv');
		if (map.sf) parseShaderVars(map.sf, 'sf');

		return vm.removeGlvarsThatJustCopyFromSvToSf(glvars);
	};

	
	//vm.Str = 
	
	//TODO make a way to call Lamgl({...}) that takes a string of js code that generates
	//the Float32Array or Mem/texture contents in CPU.
	//Maybe name it sj (j for javascript) like sv (vertex shader) and sf (fragment shader).
	//A tensor could be more general, in cpu mem or gpu mem.
	
	vm.wrap = (wrapMe,optionalSh)=>{
		if(wrapMe instanceof Float32Array){
			let sh = optionalSh || [wrapMe.length>>2, 4]; //FIXME what if its not a multiple of 4?
			let mem = vm.gpuMallocMem(sh);
			mem.set(wrapMe); //copy from CPU (Float32Array wrapMe) to GPU (WebGLTexture in mem.mut)
			return new vm.Tensor(mem);
		}else Err('wrapMe is a '+typeof(wrapMe));
	};
	
	vm.nextId_ = 1;
	vm.nextId = ()=>(++vm.nextId_); //for debugging, not used as of 2025-10-13
	
	//immutable, normally exists in a Mem. Is same shape as that mem.
	// 2026-8-31: A Tensor is a lease on pooled GPU memory; its fr countdown controls reuse, and free() invalidates the Tensor instead of deleting the WebGL texture. --GPT-5.6-sol-ultra
	vm.Tensor = function(mem,optionalFr){
		this.mem = mem;
		
		this.sp = mem.sp; //exact WebGL sized internal pixel format name
		this.sh = mem.sh; //[height, width, 4] or theoretically might someday have [zSize, height, width, 4] or [height, width, 32] etc.
		//optional this.shv = [null, [...Var's...], null] of the same number of Var's as this.sh[1] created by VarGradientGL. aka shVars.
		
		//countdown until garbcol. Each time its read in GPU,
		//this is decremented. When it reaches 0, vm.gpuFree(this)
		//is called to return that GPU memory to the pool.
		this.fr = optionalFr || vm.defaultFr;
		if(mem.tensor){
			//Err('mem already has a tensor and its not this one, mem='+mem+', thisTensor='+this);
			Err('mem already has a tensor and (TODO why did i assume this:) its not this one, mem='+mem+', thisTensor='+this);
		}else{
			mem.tensor = this;
		}
		this.id = vm.nextId(); //for debugging, not used as of 2025-10-13
	};
	
	vm.Tensor.prototype.toString = function(){
		return '[Tensor sh='+JSON.stringify(this.sh)+']';
	};
	
	//Fast. this.get().length but without calling this.get() cuz that would copy from GPU to CPU.
	vm.Tensor.prototype.size = function(){
		return this.mem.size();
	};
	
	//return a Float32Array copy of the WebGLTexture in the mem backing this Tensor
	/*GPT5.6SolExtraHighInCodex_said{{
	The readPixels dependency forces preceding GPU work needed by this texture to
	finish, so get() time can include earlier draws and is not one shader's time.
	}}*/
	vm.Tensor.prototype.get = function(){
		let startTime = 0;
		if(vm.opt.log_tensorGet_duration){
			startTime = vm.time();
		}
		if(!this.mem)Err("Cannot read an expired tensor")
		if(this.sp==="DEPTH_COMPONENT24"){
			const [h,w]=this.sh,fr=this.fr
			const sf=`precision highp float;
				precision highp sampler2D;
				uniform sampler2D srcDepth;
				out vec4 rgba;
				void main(){rgba=vec4(texelFetch(srcDepth,ivec2(gl_FragCoord.xy),0).r);}`
			try{
				this.fr++
				const rgba=Lamgl({sh:[h,w,4],srcDepth:this,sf}).rgba.getAndFree()
				const result=new Float32Array(h*w)
				for(let i=0;i<result.length;i++)result[i]=rgba[i*4]
				return result
			}finally{this.fr=fr}
		}
		let ret = this.mem.get();
		if(vm.opt.log_tensorGet_duration){
			let duration = vm.time()-startTime;
			console.log('Lamgl Tensor.get duration='+duration+' tensor='+this);
		}
		return ret;
	};

	vm.Tensor.prototype.getAndFree = function(optionalFr){
		let ret = this.get();
		this.free(optionalFr);
		return ret;
	};
	
	vm.tensors = function(map){ //Lamgl.tensors(map) as in Lamgl(map), gets all Lamgl.Tensor's in that map's values 1 level deep
		let ret = [];
		for(let k in map){
			if(map[k] instanceof vm.Tensor){
				ret.push(map[k]);
			}
		}
		return ret;
	};
	
	//Returns this Tensor with fr set.
	//Like, vm.gpuMalloc([300,500,4]).free(1) is a Tensor that will free
	//its WebGLTexture (back to the vm.texPool) after the next GPU call.
	//if optionalFr is not given or is 0, frees now.
	//If its 1, frees on the next use (1 more GPU call),
	//fr decreases by 1 each GPU call.
	vm.Tensor.prototype.free = function(optionalFr){
		if(!this.fr){
			Err('Tensor was already freed');
		}
		//GPT5.6SolExtraHighInCodex_said{{free(n) SETS the remaining-use count; it does not add n references.}}
		this.fr = optionalFr|0;
		if(!this.fr){
			vm.gpuFreeMem(this.mem); //free the WebGLTexture but not the js object
		}
		return this;
	};
	
	//use 1 more fr in the countdown, toward garbage collecting the WebGLTexture at this.fr==0,
	//but only back into the vm.texPool pool, not deleting it out of the GPU
	//(todo also that if its not used for a while and the GPU memory is needed).
	vm.Tensor.prototype.useFree = function(){
		if(this.fr){
			this.fr--;
			if(!this.fr){
				vm.gpuFreeMem(this.mem); //free the WebGLTexture but not the js object
			}
		}
	};
	
	//For if sh.length==2, not sure if we even have 1d textures in this version of webgl. Get flattened index.
	vm.Tensor.prototype.ii = function(x, w){
		return x*this.sh[0]+w;
	};

	//For if sh.length==3 like a 2d texture of vec4 per pixel. Get flattened index.
	vm.Tensor.prototype.iii = function(y, x, w){
		return (y*this.sh[0]+x)*this.sh[1]+w;
	};

	//For if sh.length==4 like a 3d texture of vec4 per pixel. Get flattened index.
	vm.Tensor.prototype.iiii = function(z, y, x, w){
		return z*this.sh[0]+(y*this.sh[1]+x)*this.sh[2]+w
	};
	
	//vm.texPool[vm.shKey(sh)] is a [] of unused vm.Mem instances of that sh/shape.
	//Keys include the pixel format sp, with RGBA32F as the default.
	//See vm.gpuMallocMem and vm.gpuFreeMem.
	vm.texPool = {};
	
	vm.verifyShEndsWithVec4 = sh=>{
		if(sh[sh.length-1] != 4) Err('Last dimension is not 4: '+Str(sh));
	};
	
	//returns a Tensor wrapping a Mem wrapping a WebGLTexture,
	//instead of that Mem. Tensor is immutable. Mem is mutable.
	//The Tensor contains whatever data was in WebGLTexture (malloc, not calloc).
	//The normal use of this, since Tensor is immutable, would be to remove the Tensor from the Mem,
	//modify the Mem, then add another Tensor to represent that new Mem state.
	vm.gpuMallocTensor = (sh,sp)=>(new vm.Tensor(vm.gpuMallocMem(sh,sp)));
	
	vm.gpuMallocMem_usesCache = true; //normal
	//vm.gpuMallocMem_usesCache = false; //test
	//console.log('vm.gpuMallocMem_usesCache='+vm.gpuMallocMem_usesCache);
	
	//Example: vm.gpuMallocMem([300,500,4]) returns a Mem.
	//allocate a texture of a chosen sh/shape from pool, in GPU mem.
	//Returns a Mem instance wrapping a WebGLTexture of 2d or 3d,
	//normally with 4 floats per pixel (vec4) as sh[sh.length-1] is normaly 4.
	//This is specificly a malloc, not calloc, as it doesnt clear the mem.
	//Only the first use of a WebGLTexture is cleared,
	//but after that it can be returned to the pool and reallocated without clearing,
	//but it should be written before read again.
	vm.gpuMallocMem = (sh,sp="RGBA32F")=>{
		const depth=sp==="DEPTH_COMPONENT24"
		if(depth){
			if(sh.length!==3||sh[2]!==1)Err("Depth shape must be [height,width,1]")
		}else if(sp==="RGBA32F")vm.verifyShEndsWithVec4(sh)
		else Err("Unsupported pixel format: "+sp)
		let k = vm.shKey(sh,sp);
		//list of Mem's whose mem.sh contents equal.
		let list = vm.texPool[k] || (vm.texPool[k] = []);
		if(vm.gpuMallocMem_usesCache && list.length){
			//console.log('gpuMallocMem returning from cache, sh='+vm.Str(sh));
			return list.pop();
		}else{
			let tex = null;
			if(sh.length==3 && sh[2]==4){
				//2d WebGLTexture with vec4 per pixel
				//console.log('gpuMallocMem makeGLTexture2dVec4, sh='+vm.Str(sh));
				tex = vm.makeGLTexture2dVec4(sh[0], sh[1]);
			}else if(depth){
				tex=vm.makeGLTexture2dVec4(sh[0],sh[1],null,sp)
			}else if(sh.length==3 && sh[2]==4){
				Todo('new 3d WebGLTexture (vec4 per pixel) of that sh='+Str(sh));
			}else{
				Todo('new WebGLTexture of that sh='+Str(sh));
			}
			return new vm.Mem(tex, sh, sp);
			//return new vm.Tensor(new vm.Mem(tex, sh));
		}
	};
	
	//Example:	mem is what a vm.gpuMalloc returned.
	//FIXME: Does not check if its already freed or if its already in texPool,
	//so only call once after each gpuMallocMem.
	vm.gpuFreeMem = mem=>{
		if(!mem){
			Err('No mem param');
		}
		if(!mem.tensor){
			Err('No mem.tensor, so was already freed');
		}
		//console.log('gpuFreeMem this='+this);
		mem.tensor.mem = null; //breaks the tensor, cant use it anymore
		mem.tensor = null;
		let k = vm.shKey(mem.sh,mem.sp);
		let list = vm.texPool[k] || (vm.texPool[k] = []);
		list.push(mem);
	};
	
	vm.shKey = (sh,sp="RGBA32F")=>sp+"_"+sh.join('_');
	
	//mutable. wraps WebGLTexture and maybe Float32Array.
	//shape is [z,y,x,4] or [y,x,4] or [y,x,1] or [500] etc. As of 2025-5-6 only [height,width,4] is supported.
	vm.Mem = function(mutableMem, shape, sp="RGBA32F"){
		this.sp = sp;
		this.mut = mutableMem;
		this.sh = shape;
		this.tensor = null; //this Mem is in the pool when this.tensor is null.
		this.id = vm.nextId(); //for debugging, not used as of 2025-10-13
	};
	
	vm.mulAll = function(vec){
		let ret = 1;
		for(let num of vec) ret *= num;
		return ret;
	};
	
	vm.Mem.prototype.size = function(){
		return vm.mulAll(this.sh);
	};
	
	//copy gpu to cpu
	vm.Mem.prototype.get = function(optionalFloat32Array){
		let size = this.size();
		let ret = optionalFloat32Array || new Float32Array(size);
		vm.copyTextureToFloat32Array(this.mut,this.sh,ret); //GPU
		return ret;
	};
	
	//vm.log_copyTextureToFloat32Array = true; //test
	vm.log_copyTextureToFloat32Array = false; //normal
	
	//vm.forceGlFinishAtEndOfEachLamglCall = false; //experimental 2026-6-26. only if !map.isSkipCompute, that has the final word. This wont actually force it if isSkipCompute.
	/*2025-8-11 Bellsack278.html gl.finish() only slows it down by about another 7%. its in Lamgl.forceGlFinishAtEndOfEachLamglCall (true or false).
	im keeping it cuz it makes my browser performance tools get (closer to, some may be way off cuz this is buggy as in delayed calculations in GPU returning early and unfinished async despite Lamgl always syncronously does CPU->GPU->CPU or GPU->GPU (the fastest) or CPU->GPU or GPU->CPU) correct measurements.
	*/
	// Normal runtime should let CPU/GPU overlap. Use the explicit sync/readback
	// q.Opt debug toggles when profiling GPU waits.
	vm.forceGlFinishAtEndOfEachLamglCall = false;
	
	/*vm.copyTextureToFloat32Array = (tex,floatsOut)=>{
		Todo();
	};*/
	vm.copyTextureToFloat32Array = (tex, sh, floatsOut) => {
		if(sh.length != 3) Todo('sh.length=='+sh.length);
		const gl = vm.Gl();
		let isTex = null;
		if(vm.log_copyTextureToFloat32Array){
			gl.isTexture(tex);
			if(!isTex){
				Err('NOT gl.isTexture(tex) at the start of copyTextureToFloat32Array, see bug in bellsack190_mostBallsMoveDiffDirectionsButAfter10SecondsGLCrashesSeeDetailsInFIXMETextInUI.html vs that bug does not happen in bellsack183.html, if you wait about [30 seconds or 2000 video frames].');
			}
		}
		//console.log('copyTextureToFloat32Array, lamglLoopBody_count='+(lamglLoopBody_count)+', gl.isTexture(tex)='+isTex+', sh='+Lamgl.Str(sh)+' floatsOut.length='+floatsOut.length+' typeof(tex)='+typeof(tex));

		// Assume the texture is 2D and in RGBA32F format
		// Find the dimensions from floatsOut.length and assume vec4 per pixel
		let totalFloats = floatsOut.length;
		let height = sh[0];
		let width = sh[1];
		let pixels = totalFloats/sh[2];
		
		//FIXME sh.length-4 is zSize in 3d texture. should i reverse this?
		//let height = sh[sh.length-3], width = sh[sh.length-2], floatsPerPixel = sh[sh.length-1];
		
		/*let pixels = totalFloats / 4;
		let width = Math.ceil(Math.sqrt(pixels));
		let height = Math.ceil(pixels / width); //TODO choose width and height better
		*/

		// Create a temporary frameBuffer and attach the texture to it
		const frameBuffer = gl.createFramebuffer();
		if(vm.log_copyTextureToFloat32Array) console.log('copyTextureToFloat32Array, after gl.createFramebuffer gl.isTexture(tex)='+gl.isTexture(tex));
		gl.bindFramebuffer(gl.FRAMEBUFFER, frameBuffer);
		if(vm.log_copyTextureToFloat32Array) console.log('copyTextureToFloat32Array, after gl.bindFramebuffer gl.isTexture(tex)='+gl.isTexture(tex));
		gl.viewport(0, 0, width, height);
		if(vm.log_copyTextureToFloat32Array) console.log('copyTextureToFloat32Array, after gl.viewport(0, 0, '+width+', '+height+') gl.isTexture(tex)='+gl.isTexture(tex));
		gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
		if(vm.log_copyTextureToFloat32Array) console.log('copyTextureToFloat32Array, after gl.framebufferTexture2D gl.isTexture(tex)='+gl.isTexture(tex));

		let status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
		if (status !== gl.FRAMEBUFFER_COMPLETE) {
			// Clean up before erroring out
			gl.bindFramebuffer(gl.FRAMEBUFFER, null);
			gl.deleteFramebuffer(frameBuffer);
			Err('Framebuffer not complete: ' + status);
		}

		// Read pixels from the frameBuffer into the Float32Array
		gl.readPixels(
			0, 0, width, height,
			gl.RGBA, gl.FLOAT,
			floatsOut
		);

		// Clean up
		gl.bindFramebuffer(gl.FRAMEBUFFER, null);
		gl.deleteFramebuffer(frameBuffer);
	};
	
	//skip_gl_getProgramParameter_LINK_STATUS: true, //experiment 2026-6-26, will this make compiling faster? no or not much.
	vm.skip_gl_getProgramParameter_LINK_STATUS = false; //2024-5-9-640pET defaulting this to false (dont skip) cuz of I turned SKLT=F (dont skip) by clicking the button and this neuralnet nnet_1715286589.548.dagball compiled in about .1 second when I changed {nodes 12} to {nodes 13}.
	//skip_gl_getProgramParameter_LINK_STATUS: true, //normal as of 2024-5-9 cuz it made compiling GLSL alot faster, probably some thread thing it didnt have to wait on, considering theres multiple off-screen canvases.
	//skip_gl_getProgramParameter_LINK_STATUS: false, //normal before 2024-5-9, but TODO experimentally trying skipping it cuz this line takes .1 to 20 seconds and is likely causing threads to wait on eachother
	//skip_gl_getProgramParameter_LINK_STATUS: true, //for testing, or maybe it will work out this way?
	//vm.skip_gl_getProgramParameter_LINK_STATUS = true, //2025-7-19 changed this to true (was undefined) cuz page loading slow
	
	//copy cpu to gpu
	vm.Mem.prototype.set = function(float32Array){
		vm.copyFloat32ArrayToTexture(float32Array,this.mut,this.sh);
	};
	
	// --- CPU â†’ GPU upload ----------------------------------------------
	vm.copyFloat32ArrayToTexture = (src, tex, sh) => {
		// sh is the tensor shape that texture represents, e.g. [h, w, 4]
		if (!sh || sh.length !== 3 || sh[2] !== 4) {
			Err('copyFloat32ArrayToTexture: shape must be [height,width,4]');
		}
		const gl	 = vm.Gl();
		const height = sh[0];
		const width	= sh[1];

		gl.bindTexture(gl.TEXTURE_2D, tex);
		gl.texSubImage2D(
			gl.TEXTURE_2D,
			0,				 // level
			0, 0,				// x-offset, y-offset
			width, height,	 // size
			gl.RGBA,			 // format
			gl.FLOAT,			// type
			src				// the Float32Array with 4*width*height values
		);
	};

	
	vm.webglType = 'webgl2'; //If you change this from 'webgl2' to 'webgl', some features wont be there and it will break.
	vm.glslVersionString = '#version 300 es'; //WebGL2 GLSL ES 300
	
	//returns 'Uint8Array' or 'Float64Array' or 'object' or 'number' or 'string' for example.
	vm.jsType = x=>(ArrayBuffer.isView(x) ? x.constructor.name : typeof(x)),
	
	vm.gl = null; //the only GL instance, normally WebGL2 GLSL ES 300
	vm.glCanv = null;
	//vm.isDoExperimentY2026M8D2_loadGlExtension_KHR_parallel_shader_compile = true; //warning breaks http (but https still works) at public urls if isSkipCompute
	vm.isDoExperimentY2026M8D2_loadGlExtension_KHR_parallel_shader_compile = false; //normal 2026-8-2.
	console.log('Lamgl.isDoExperimentY2026M8D2_loadGlExtension_KHR_parallel_shader_compile = '+vm.isDoExperimentY2026M8D2_loadGlExtension_KHR_parallel_shader_compile);
	if(vm.isDoExperimentY2026M8D2_loadGlExtension_KHR_parallel_shader_compile) console.log('which if true would disable http on public URLs (but https would still work), so avoid it unless you have good reason since https can be disabled by "https cert revoke" which disables your GPU in this browser tab if so and can be used as a censoring system, except at file/localhost URLs which are still counted as secure_context. Best not to use that.');
	else console.log('false so you have both http and https available. Either way only if you set up your own https or if this is a https website already.');
	const secureContextAsyncCompileExperimentDescription =
		'IsAllowAPIsThatRequireBrowserSecureContext: This makes the system incompatible with http at public URLs (but remains compatible with https either way, and localhost/file URLs count as secure_context) and therefore vulnerable to censoring by "https cert revoke". As of 2026-8, Chromium browsers do async compiling (see isSkipCompute in Lamgl {} params) in both http and https, and Firefox does not (sync only, no async). This is being added as an experiment to try to get Firefox to do async too. If it is turned off, then you\'ll get short loading (game stops for 0.1 to 2 seconds) times when you load a new Zoo or any GL shader, in Firefox. Firefox might not work either way, but try this experiment.';
	const glExtensions = vm.glExtensions = {
		EXT_color_buffer_float: {
			startedLoading: false,
			lastGlErrorLoading: null,
			lastVarPermissionErrorLoading: null,
			isLoaded: false,
			extension: null,
			varPermissionPaths: [],
			description: 'Existing required WebGL extension. This turns on render-to-float-texture support used by Lamgl Tensor outputs.',
		},
		WEBGL_color_buffer_float: {
			startedLoading: false,
			lastGlErrorLoading: null,
			lastVarPermissionErrorLoading: null,
			isLoaded: false,
			extension: null,
			varPermissionPaths: [],
			description: 'Fallback WebGL float color buffer extension, tried if EXT_color_buffer_float is not available.',
		},
		KHR_parallel_shader_compile: {
			startedLoading: false,
			lastGlErrorLoading: null,
			lastVarPermissionErrorLoading: null,
			isLoaded: false,
			extension: null,
			varPermissionPaths: ['q.Opt.IsAllowAPIsThatRequireBrowserSecureContext'], //not implemented as of 2026-8-2.
			description: secureContextAsyncCompileExperimentDescription,
		},
	};
	vm.glLoadExtension = name=>{
		let info = glExtensions[name];
		if(!info){
			info = glExtensions[name] = {
				startedLoading: false,
				lastGlErrorLoading: null,
				lastVarPermissionErrorLoading: null,
				isLoaded: false,
				extension: null,
				description: 'Dynamically registered WebGL extension.',
			};
		}
		info.startedLoading = true;
		info.lastGlErrorLoading = null;
		info.lastVarPermissionErrorLoading = null;
		//varPermissionPaths is metadata only, not implemented/enforced as of 2026-8-2.
		try{
			let gl = vm.Gl();
			let ext = gl.getExtension(name);
			let glErr = gl.getError();
			info.lastGlErrorLoading = glErr || null;
			info.isLoaded = !!ext;
			info.extension = ext || null;
			return info.extension;
		}catch(e){
			info.isLoaded = false;
			info.extension = null;
			info.lastGlErrorLoading = ''+e;
			return null;
		}
	};
	//vm.glCanvasHeight = 1; //1x1 canvas, cuz gonna use gl_VertexID instead of 2 triangles that form a rectangle covering the canvas
	//vm.glCanvasWidth = 1;
	
	//vm.glCanvasHeight = 225;
	//vm.glCanvasWidth = 300;
	
	//Graphics raymarch sharding default 2026-7-29.
	//Width must be multiple of 256 and height multiple of 8.
	//This is designed for 1 2x2 4x4 8x8 = 85 graphics shards to work with a SIMD size of 32 GPU cores that must do the same opcode at the same time, likely 32 pixels horizontally each its own GPU thread.
	vm.glCanvasHeight = 192;
	vm.glCanvasWidth = 256;
	//vm.glCanvasHeight = 384;
	//vm.glCanvasWidth = 512;
	//vm.glCanvasHeight = 768;
	//vm.glCanvasWidth = 1024;
	//vm.glCanvasHeight = 1536;
	//vm.glCanvasWidth = 2048;

	if(vm.glCanvasWidth%256 || vm.glCanvasHeight%8){
		throw new Error('Graphics resolution must be width%256==0 and height%8==0, got '+vm.glCanvasWidth+'x'+vm.glCanvasHeight);
	}
	
	//vm.glCanvasHeight = 600;
	//vm.glCanvasWidth = 800;
	//vm.glCanvasHeight = 1200;
	//vm.glCanvasWidth = 800;
	
	//vm.glCanvasHeight = 768;
	//vm.glCanvasWidth = 1024;
	
	//2k resolution
	//vm.glCanvasHeight = 1080
	//vm.glCanvasWidth = 2048;
	
	//vm.glCanvasHeight = 150;
	//vm.glCanvasWidth = 200;
	//vm.glCanvasHeight = 75; //low res
	//vm.glCanvasWidth = 100; //low res
	vm.setBootOptionsInGl = gl=>{
		//so it ignores .w in vec4(red,green,blue,depth) (search for "rgbd"), doesnt use it as transparency, in graphicsMain
		//and graphicsDebug (changing that to q.Opt.IsGraphicsDebug.p) and todo graphicsOverlay.
		gl.disable(gl.BLEND);
	};
	// 2026-8-31: Lazily creates the one shared WebGL2 canvas/context and installs its global rendering state and context-loss diagnostics. --GPT-5.6-sol-ultra
	vm.Gl = ()=>{
		if(!vm.gl){
			performance.mark('bellsack.startup.webglContextStart');
			let c = document.createElement("canvas");
			c.setAttribute("height", ''+vm.glCanvasHeight);
			c.setAttribute("width", ''+vm.glCanvasWidth);
			c.addEventListener('webglcontextlost', function(event){
				//event.preventDefault();
				//activeContexts.delete(context);
				console.log('Lamgl says canvas event webglcontextlost (which may happen for example if you texelFetch read outside allowed rectangle or read arrays in private glsl memory (local to 1 GPU core and possibly synced in a SIMD group of (most common size is) 32 cores) outside that memory, just restart the browser tab and try again or maybe if you make a new gl object that will work, event='+event);
				/*console.log('TinyGLSL says canvas event webglcontextlost, event='+event);
				if(TinyGlsl.do_clearAllCache_whenWebglContextLost){
					console.log('TinyGlsl.do_clearAllCache_whenWebglContextLost STARTING TinyGlsl.clearAllCache()...');
					TinyGlsl.clearAllCache();
					console.log('TinyGlsl.do_clearAllCache_whenWebglContextLost DONE TinyGlsl.clearAllCache().');
				}*/
			}, false);
			vm.glCanv = c;
			
			let glOpts = {
				powerPreference: 'high-performance', //trying this 2026-6-13
			};
			let gl = vm.glCanv.getContext(vm.webglType, glOpts);
		if(!gl)Err('WebGL 2 is required. Check your browser graphics settings.')
			let glErr = gl.getError();
			if(glErr) Err('after canvas.getContext(TinyGlsl.webglType), gl.getError()='+glErr);
			vm.gl = gl; //set before vm.glLoadExtension so it can use vm.Gl() without boot recursion.
			if(!vm.glLoadExtension('EXT_color_buffer_float')){ //this turns the extension on. its not just checking if it exists.
				console.log("gl.getExtension('EXT_color_buffer_float') failed, about to try WEBGL_color_buffer_float");
				if(!vm.glLoadExtension('WEBGL_color_buffer_float')){
					console.log("gl.getExtension('WEBGL_color_buffer_float') failed.");
					Err('Both EXT_color_buffer_float (ben using only this one until 2026-4) and WEBGL_color_buffer_float (may try it some time, GPT-o3 thinks Safari uses it and lacks EXT_, and would be compatible) failed, not all computers or GPU drivers support them, so cant return 4 float32s per pixel (instead of 4 bytes). We use that for a variety of things, such as matmul, 3d vectors, storing uint24 ids of things, etc, tho some of that is incomplete.');
				}
			}
			vm.setBootOptionsInGl(gl);
			let isContextLost = gl.isContextLost();
			console.log('creating gl context, gl.isContextLost()=='+isContextLost);
			if(isContextLost) Err('gl.isContextLost()=='+isContextLost+
				', see https://developer.mozilla.org/en-US/docs/Web/API/WebGLRenderingContext/isContextLost');
			console.log('Returning new webgl context '+gl);
			performance.mark('bellsack.startup.webglContextEnd');
		}
		return vm.gl;
	};
	
	//string to [] list of string lines
	vm.lines = code=>code.split(/(?:\r\n)|\n|\r/); //?: starts a noncapturing group, so it doesnt include those in the returned list, just whats between
	
	//Return the vertex count that Lamgl.callGPU should pass to gl.drawArrays.
	//Priority: 1) map.verts  2) product of map.sh dimensions (ignoring the last channel slot).
	//This is meant to fix bug bellsackBugSparsePointsDoesSameNumberOfGpuThreadsAsXYDense 2025-12-15+.
	/*
			sf: `out vec4 inOutColor;							// writing directly back
			void main(){ inOutColor = vec4(1.0, 0.85, 0.1, 1.0); }	// solid debug yellow. FIXME put color in .w of pts and get it out of there`,
			pts: pts,
			ptsW, totalPts,
			camPos, camRight, camUp, camFwd,
			tanHalfFovY: Math.tan(opt.fovY_deg * Math.PI / 360),
			aspect: scrW / scrH,

			// draw *into* the existing texture
			inOutColor: prevPic_rgbd
		}).inOutColor;										// same tensor, now with dots
	};
	sh in lamgl means the output size [height,width,4]. It does not have an input size, cuz it just runs 1 thread per output pixel. This seems incompletely designed and works by accident or by chance that the number of sparse points is less than the number of dense pixels. I think we need verts field. value is an integer that goes in gl.drawArrays(gl.POINTS, 0, numVerts); instead of multiplying numVerts *= sh[d]; but if u dont give verts it will compute it that same way. Lamgl({verts: numVerts, sh:[output size...]) }else{ //gl_VertexID //console.log('Lamgl doing points as gl_VertexID.'); //=== run shader for every pixel/voxel using gl_VertexID === let numVerts = 1; for(let d = 0; d < sh.length - 1; d++){ // multiply all dims except the last (==4) numVerts *= sh[d]; } gl.drawArrays(gl.POINTS, 0, numVerts); // no VBO needed â€“ gl_VertexID drives the math }
	*/
	vm.mapToNumVerts = map=>{
		if(map.verts !== undefined){
			return map.verts;
		}else{
			let n = 1;
			for(let i = 0; i<map.sh.length-1; i++){
				n *= map.sh[i]; //usually this is just height*width.
			}
			return n;
		}
	};

	
	//as comments at end of most lines
	vm.addLineNumbers = code=>{
		let lines = vm.lines(code);
		let code3 = '';
		let lineNum = 1;
		for(let line of lines){
			if(line.startsWith('#version')){ //dont comment on the first line
				code3 += line+'\n';
			}else{
				code3 += line+' //'+(lineNum)+'\n';
			}
			lineNum++;
		}
		return code3;
	};
	
	
	vm.removeGlslComments = s=>{ //experimental by GPT 2026-6-25. See if removing comments makes compiling faster.
		let out = "";
		let i = 0;
		while(i<s.length){
			let c = s[i];
			let n = s[i+1];

			if(c=="/"&&n=="/"){
				out += " ";
				i += 2;
				while(i<s.length&&s[i]!="\n"&&s[i]!="\r") i++;
				continue;
			}

			if(c=="/"&&n=="*"){
				out += " ";
				i += 2;
				while(i<s.length){
					if(s[i]=="*"&&s[i+1]=="/"){
						i += 2;
						break;
					}
					if(s[i]=="\r"){
						out += "\r";
						if(s[i+1]=="\n"){
							out += "\n";
							i += 2;
						}else{
							i++;
						}
					}else if(s[i]=="\n"){
						out += "\n";
						i++;
					}else{
						i++;
					}
				}
				out += " ";
				continue;
			}

			out += c;
			i++;
		}
		return out;
	}
	vm.makeGLTexture2dVec4_count = 0;
	
	vm.makeGLTexture2dVec4=(height,width,optionalFloat32Array,sp="RGBA32F")=>{
		if(sp!=="RGBA32F"&&sp!=="DEPTH_COMPONENT24")Err("Unsupported pixel format: "+sp)
		vm.makeGLTexture2dVec4_count++;
		//console.log('makeGLTexture2dVec4, height='+height+' width='+width+' optionalFloat32Array_exists='+!!optionalFloat32Array+' makeGLTexture2dVec4_count='+vm.makeGLTexture2dVec4_count);
		let gl = vm.Gl();
		let t = gl.createTexture();
		gl.bindTexture(gl.TEXTURE_2D, t);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
		if(sp==="DEPTH_COMPONENT24"){
			gl.texStorage2D(gl.TEXTURE_2D,1,gl[sp],width,height)
			return t
		}
		let floats = optionalFloat32Array || null;
		//gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, height, 0, gl.RGBA, gl.FLOAT, floats);
		gl.texImage2D(
			gl.TEXTURE_2D,
			0,
			gl[sp],
			width,
			height,
			0,
			gl.RGBA,
			gl.FLOAT,
			floats
		);
		return t;
	};
	
	vm.defaultFr = 1<<30;
	
	vm.vm = vm; //so Lamgl.vm is vm. Lamgl is a Proxy
	
	vm.jsNumToGlslFloat = jsNum=>{
		let s = ''+jsNum;
		if(!s.includes('.') && !s.includes('e')) s += '.'; //Examples: '3.', '3.45', '5e-10', '-5e-10'
		return s;
	};

	let Str = vm.Str = value => {
		if (value === null) return 'null';
		if (value === undefined) return 'undefined';
		if(value instanceof Float32Array) return 'Float32Array.of('+value.join(', ')+')';
		if(value.length) return JSON.stringify(value);
		if (typeof value === 'symbol') return value.toString();
		if (typeof value === 'function') return '[Function]';
		if (value instanceof WebGLTexture) return 'WebGLTexture';
		if (value instanceof vm.Tensor) return value.toString();
		if (typeof value === 'object'){
			//if(value.length) return String(value);
			//else{
				let s = '{';
				for(let key in value){
					console.log('key='+key);
					if(s.length>1) s += ',';
					s += key+': '+Str(value[key]);
				}
				return s+'}';
			//}
		}
		if(value.toString){
			return value.toString();
		}
		try {
			return 'THING';
		} catch (e) {
			return Object.prototype.toString.call(value);
		}
	};
	
	vm.timeOffset_ = performance.timing.navigationStart;
	//UTC seconds with fraction. More precise than Date.now()*.001. Chrome seems to have 4 digits after decimal point, and brave and firefox 3 digits.
	vm.time = ()=>((vm.timeOffset_+performance.now())*.001);

	const Lamgl = vm.Lamgl = new Proxy(vm, {
		apply: (target, thisArg, args) => {
			//console.log('Proxy.apply target=' + target + ' thisArg=' + thisArg + ' args=' + args);
			return target.call(...args); //seems pointless compared to Lamgl being a function from the start, but it makes Lamgl(thing) call some function... TODO track this proxy stuff down but i know theres a Lamgl.callGPU in there. Its probably just Lamgl.call. Comments need organizing. U cant both use js .prototype class-like/object-oriented stuff AND be a function. I fixed it so u can, and I do, and it cost the use of Proxy for every Lamgl call but thats not the bottleneck. Lamgl.doBasicTests() for example. But also Lamgl({...details of GPU call...})=>mapOfTensors and Lamgl(someFloat32Array,[height,width,4])=>tensor.
		},
		get: (target, prop, receiver) => {
			//console.log('Proxy.get target=' + Str(target) + ' prop=' + Str(prop) + ' receiver=' + Str(receiver));
			if (typeof prop === "symbol") {
				// Directly pass through all symbol accesses
				return target[prop];
			}
			// Access properties like 'doBasicTests'
			if (prop in target) {
				return target[prop];
			}
			return Reflect.get(target, prop, receiver);
			//return Reflect.get(target, prop, receiver);
		}
	});
	
	vm.caches = {type: 'lamgl_caches'};
	
	//if this is nonnull (a {}), then TinyGlsl.cache(key,lazyVal) puts stats into it when lazyVal is called but does not store the output of lazyVal here.
	//TODO This could get big so it waits for it to be set to {} externally (by a button in dagball normally)
	//vm.cacheStats = null; //normal
	vm.cacheStats = vm.debug.cacheStats = {}; //test; keep the historical alias.
	
	//returns the last value returned by lazyVal() or reuses it if exists for same key.
	vm.cache = function(key, lazyVal){
		if(key === undefined) throw 'key is undefined';
		if(lazyVal === undefined) throw 'lazyVal is undefined';
		let val = Lamgl.caches[key];
		if(val === undefined){
			Lamgl.debug.cacheMisses++;
			//putTid: put a .tid field that is dagball.timeId() so can be deleted in same order as created (or reverse order?) Or might help in choosing the order in some cases?
			let startTime;
			if(Lamgl.cacheStats){
				startTime = Lamgl.time();
			}
			//val = Lamgl.caches[key] = Lamgl.putTid(lazyVal());
			val = Lamgl.caches[key] = lazyVal();
			Lamgl.debug.cacheKeyCountHighWater = Math.max(
				Lamgl.debug.cacheKeyCountHighWater,
				Object.keys(Lamgl.caches).length-1 //exclude the fixed `type` metadata key
			);
			if(Lamgl.cacheStats){
				let now = Lamgl.time();
				let map = Lamgl.cacheStats[key] = Lamgl.cacheStats[key] || {};
				let duration = now-startTime;
				map.count = (map.count|0)+1;
				map.lastDurationEndTime = now;
				map.lastDuration = duration; //FIXME this isnt running again during second third... GPU calls, only the first per shader/etc, cuz if(val === undefined) is not the right place for it. This is a compile stat.
				if(!map.firstDuration){
					map.firstDuration = duration;
				}
			}
		}else Lamgl.debug.cacheHits++;
		return val;
	};
	
	//as comments at end of most lines
	vm.addLineNumbers = code=>{
		//FIXME this "?: starts a noncapturing group, so it doesnt include those in the returned list,
		//just whats between" stuff sounds like it could have bugs. test it with variety of line endings
		//and unexpected combos of them with other text.
		let lines = code.split(/(?:\r\n)|\n|\r/); //?: starts a noncapturing group, so it doesnt include those in the returned list, just whats between
		let code3 = '';
		let lineNum = 1;
		for(let line of lines){
			if(line.startsWith('#version')){ //dont comment on the first line
				code3 += line+'\n';
			}else{
				code3 += line+' //'+(lineNum)+'\n';
			}
			lineNum++;
		}
		return code3;
	};
	
	vm.float32ArrayTranspose = (matBC,sizeB,sizeC)=>{
		let matCB = new Float32Array(sizeC*sizeB);
		for(let b=0; b<sizeB; b++) for(let c=0; c<sizeC; c++){
			matCB[c*sizeB+b] = matBC[b*sizeC+c];
		}
		return matCB;
	};
	
	vm.countNonzeros = function(floats){
		let count = 0;
		for(let i=0; i<floats.length; i++) if(floats[i]) count++;
		return count;
	};
	
	vm.testNearEqualFloatArrays = (a,b,epsilon,comment)=>{
		if(a.length != b.length) Err('TEST FAIL Array lengths differ '+a.length+' '+b.length+', '+comment);
		for(let i=0; i<a.length; i++){
			let diff = Math.abs(a[i]-b[i]);
			if(diff > epsilon) Err('TEST FAIL at i='+i+' '+a[i]+' != '+b[i]+', diff='+diff+', epsilon='+epsilon+', '+comment);
		}
		console.log('Test pass, '+comment);
	};

	// Regression tests use small, deterministic tensors and check every component.
	function checkDraw(ok,msg){
		if(!ok)Err("Lamgl draw test failed: "+msg)
	}
	function rejectDraw(map,why){
		try{vm.callGPU(map)}catch(e){
			if(e.message.includes(why))return
			throw e
		}
		Err("Lamgl accepted invalid draw: "+why)
	}
	vm.testInstances=()=>{
		const sh=[5,9,4],data=new Float32Array(5*9*4).fill(-1)
		const sv=`flat out highp int id;
			void main(){
				id=gl_InstanceID;
				int v=gl_VertexID;
				vec2 p=vec2(3*id,1)+vec2(2*(v&1),3*(v>>1));
				gl_Position=vec4(p/vec2(4.5,2.5)-1.,0.,1.);
			}`
		const sf=`flat in highp int id;
			out vec4 ink;
			void main(){ink=vec4(float(id),gl_FragCoord.xy,1.);}`
		for(const instances of [0,3,1]){
			const ink=Lamgl({sh,sv,sf,instances,ink:Lamgl(data,sh).free(1)}).ink.getAndFree()
			for(let i=0;i<data.length;i++){
				const x=(i>>2)%9,y=Math.floor(i/36),id=Math.floor(x/3)
				const hit=id<instances&&x%3<2&&y>=1&&y<4
				checkDraw(ink[i]===(hit?[id,x+.5,y+.5,1][i&3]:-1),'instances='+instances+' component '+i)
			}
		}
		for(const instances of [-1,.5,2147483648])rejectDraw({sh,sv,sf,instances},'Invalid instance')
		rejectDraw({sh,sf,instances:1},'Invalid instance')
		const legacy=Lamgl({sh:[1,1,4],instances:7,depth:.5,sf:`uniform int instances;
			uniform float depth;
			out vec4 ink;
			void main(){ink=vec4(float(instances)+depth);}`})
		checkDraw(!legacy.depth&&legacy.ink.getAndFree().every(x=>x===7.5),'legacy uniform names')
		// Sampling the prior output forbids in-place writes, even on its last use.
		const prev=Lamgl(Float32Array.of(1,2,3,4,5,6,7,8),[1,2,4]),old=prev.mem
		const alias=Lamgl({sh:[1,2,4],prev:prev.free(1),ink:prev,sf:`precision highp float;
			precision highp sampler2D;
			out vec4 ink;
			uniform sampler2D prev;
			void main(){
				if(gl_FragCoord.x<1.)discard;
				ink=texelFetch(prev,ivec2(0),0)+1.;
			}`}).ink
		checkDraw(alias.mem!==old&&!prev.fr,'sampler alias')
		checkDraw(alias.getAndFree().every((x,i)=>x===[1,2,3,4,2,3,4,5][i]),'sparse copy')
		console.log('Test pass, testInstances')
	}
	vm.testdepthbuffer=()=>{
		const sh=[3,8,4],keys=['ink','meta','depth']
		const empty=()=>Lamgl(new Float32Array(96),sh).free(1)
		const sv=`flat out highp int id;
			void main(){
				id=gl_InstanceID;
				int v=gl_VertexID;
				gl_Position=vec4(float(id)*.5+float(v&1)-1.,float(v>>1)*2.-1.,0.,1.);
			}`
		const sf=`flat in highp int id;
			uniform float z;
			uniform float tag;
			layout(location=0) out vec4 ink;
			layout(location=1) out vec4 meta;
			void main(){
				gl_FragDepth=z+.25*float(id);
				ink=vec4(tag+gl_FragDepth);
				meta=vec4(10.+gl_FragDepth);
			}`
		const job={sh,sv,sf,instances:2,z:.25,tag:1}
		function verify(set,expected){
			for(const key of keys){
				const t=set[key],fr=t.fr,n=key==='depth'?1:4,values=t.get()
				const sp=key==='depth'?'DEPTH_COMPONENT24':'RGBA32F'
				checkDraw(t.sp===sp&&t.mem.sp===sp,key+' pixel format')
				checkDraw(t.fr===fr&&t.sh.join()==='3,8,'+n&&values.length===24*n,key+' shape or lease')
				for(let i=0;i<values.length;i++){
					const z=expected[Math.floor(i/(2*n))%4]
					const want=n===1?z:z===1?0:z+(key==='ink'?1:10)
					checkDraw(Math.abs(values[i]-want)<1e-6,key+' component '+i+' expected '+want+' got '+values[i])
				}
			}
		}
		const skipped=Lamgl({...job,ink:empty(),meta:empty(),depth:true,isSkipCompute:true})
		checkDraw(skipped.depth.sh.join()==='3,8,1'&&skipped.ink.get().every(x=>x===0),'compile only')
		for(const k of keys)skipped[k].free()
		const a=Lamgl({...job,ink:empty(),meta:empty(),depth:true})
		const before=[.25,.25,.5,1],after=[0,0,.25,1]
		verify(a,before)
		for(const k of keys)a[k].free(2)
		const b=Lamgl({...job,...a,z:0})
		verify(b,after)
		// Zero is exactly representable. A tie must preserve the earlier color.
		const tie=Lamgl({...job,...b,z:0,tag:9,instances:1})
		verify(tie,after)
		for(const k of keys)tie[k].free()
		verify(a,before)
		const mem=keys.map(k=>a[k].mem)
		const c=Lamgl({...job,...a,z:.5})
		verify(c,before)
		verify(b,after)
		for(const [i,k] of keys.entries()){
			checkDraw(!a[k].fr&&c[k].mem===mem[i]&&b[k].mem!==mem[i],k+' reuse or copy')
			c[k].free()
			b[k].free()
		}
		checkDraw(vm.shKey([3,8,1],'RGBA32F')!==vm.shKey([3,8,1],'DEPTH_COMPONENT24'),'format pool keys')
		let shapeRejected=false
		try{vm.gpuMallocMem([3,8,1])}catch(e){shapeRejected=e.message.includes('Last dimension is not 4')}
		checkDraw(shapeRejected,'depth must be explicitly requested')
		const clear=Lamgl({...job,ink:empty(),meta:empty(),instances:0,depth:true})
		verify(clear,[1,1,1,1])
		rejectDraw({...job,depth:true,sc:true},'depth requires')
		rejectDraw({...job,depth:clear.ink},'Mismatched')
		rejectDraw({...job,ink:clear.ink,meta:clear.ink},'distinct')
		const small=Lamgl(new Float32Array(4),[1,1,4])
		rejectDraw({...job,ink:small},'Mismatched')
		small.free()
		for(const k of keys)clear[k].free()
		rejectDraw({...job,depth:clear.depth},'expired')
		console.log('Test pass, testdepthbuffer')
	}
	vm.doBasicTests = ()=>{
		console.log('START Lamgl.doBasicTests()');
		
		let testA = Lamgl({
			sh: [1, 1, 4], //output tensor shape
			sv: `#version 300 es
				precision highp float;
				void main(){
					gl_Position = vec4(0.,0.,0.,1.0);
					gl_PointSize = 1.0;
				}`,
			sf: `#version 300 es
				precision highp float;
				out vec4 result;
				void main(){
					result = vec4(2.,3.+4.,44.,55.);
				}`,
		});
		let correctA = Float32Array.of(2.,7.,44.,55.);
		let observedA = testA.result.get();
		//console.log('testA='+JSON.stringify(testA));
		console.log('testA='+Str(testA));
		console.log('correctA='+Str(correctA));
		console.log('observedA='+Str(observedA));
		vm.testNearEqualFloatArrays(observedA,correctA,0, 'one vec4');

		/*
		Int32 uniforms must not silently travel through float32. These values are odd
		integers near 2**29, where float32 spacing is 32, so a float upload cannot
		preserve them. The shaders return exact 16-bit halves because the render target
		is float32 and cannot itself hold each complete test integer exactly.
		*/
		const exactIntValues = Int32Array.of(2**29-1,2**29-3,2**28+1,2**30-1);
		const decodeExactIntHalves = floats=>{
			let ints = new Int32Array(floats.length>>1);
			for(let i=0;i<ints.length;i++)ints[i]=floats[i*2]+floats[i*2+1]*65536;
			return ints;
		};
		let intArrayTest = Lamgl({
			sh:[1,2,4],
			sf:`uniform int exactInts[4];
				out vec4 result;
				void main(){
					int i=int(gl_FragCoord.x)*2;
					int a=exactInts[i];
					int b=exactInts[i+1];
					result=vec4(float(a&65535),float(a>>16),float(b&65535),float(b>>16));
				}`,
			exactInts:exactIntValues,
		});
		let observedIntArray = decodeExactIntHalves(intArrayTest.result.get());
		vm.testNearEqualFloatArrays(observedIntArray,exactIntValues,0,'Int32Array uniform int[4] exact values including 2**29-1');

		let ivec4Test = Lamgl({
			sh:[1,2,4],
			sf:`uniform ivec4 exactIvec4;
				out vec4 result;
				void main(){
					ivec2 pair=int(gl_FragCoord.x)==0?exactIvec4.xy:exactIvec4.zw;
					result=vec4(float(pair.x&65535),float(pair.x>>16),float(pair.y&65535),float(pair.y>>16));
				}`,
			exactIvec4:exactIntValues,
		});
		let observedIvec4 = decodeExactIntHalves(ivec4Test.result.get());
		vm.testNearEqualFloatArrays(observedIvec4,exactIntValues,0,'Int32Array uniform ivec4 exact values including 2**29-1');
		
		
		console.log('doBasicTests, Lamgl='+Lamgl);
		let arr = Lamgl(Float32Array.of(2,3,4,5.67,100,200,300,400),[1,2,4]);
		console.log('doBasicTests, arr='+arr);
		let testD = Lamgl({
			sh: [128, 128, 4], //output tensor shape
			sv: `#version 300 es
				precision highp float;
				flat out int vID;
				void main(){
					int idy = gl_VertexID>>7;
					int idx = gl_VertexID&127;
					//x and y go in range -1 to 1, +.5 so its in center of pixel and doesnt get dropped
					gl_Position = vec4((float(idx)+.5)/128.*2.-1., (float(idy)+.5)/128.*2.-1., 0., 1.0);
					gl_PointSize = 1.0;
					vID = gl_VertexID; //so sf can get it
				}`,
			sf: `#version 300 es
				precision highp float;
				layout(location = 0) out vec4 result;
				flat in int vID;
				uniform sampler2D someArray;
				//todo sampler2d or something called someArray
				void main(){
					//result = vec4(gl_VertexID, 0., 0., 1.);
					float f = texelFetch(someArray, ivec2(vID&1,0), 0).x;
					result = vec4(float(vID), 7., f, 1.);
				}`,
			someArray: arr,
		});
		let correctD = new Float32Array(128*128*4);
		for(let y=0; y<128; y++) for(let x=0; x<128; x++){
			let i = (y*128+x)*4;
			let gl_VertexID = i/4;
			correctD[i] = gl_VertexID;
			correctD[i+1] = 7;
			correctD[i+2] = x&1 ? 100 : 2; //from Float32Array.of(2,3,4,5.67,100,200,300,400)
			correctD[i+3] = 1;
		}
		let observedD = testD.result.get();
		console.log('testD='+Str(testD));
		console.log('correctD='+Str(correctD));
		console.log('observedD='+Str(observedD));
		vm.testNearEqualFloatArrays(correctD,observedD,0, 'testD');
		
		
		
		/** from TinyGLSL
		let tenThousandFloatsOut = TinyGlsl.simple('', 'ret = float(id)*float(id);', Float32Array.of(0), null, 1000, 10);
		let correct5678 = 5678*5678;
		let observed5678 = tenThousandFloatsOut[5678];
		if(correct5678 != observed5678){
			throw 'correct5678='+correct5678+' observed5678='+observed5678;
		}
		console.log('tenThousandFloatsOut test pass');
		*/
		
		let tenThousandFloatsOut = Lamgl({
			sh:[100, 25, 4],
			sv:`#version 300 es
				precision highp float;
				flat out vec4 tempColor;
				float outFunc(int i){
					return float(i)*float(i); //ret = float(id)*float(id); like in TinyGLSL
				}
				const int height = 100;
				const int width = 25;
				void main(){
					int idy = gl_VertexID/width;
					int idx = gl_VertexID%width;
					gl_Position = vec4((float(idx)+.5)/float(width)*2.-1., (float(idy)+.5)/float(height)*2.-1., 0., 1.0);
					gl_PointSize = 1.0;
					int i = gl_VertexID<<2;
					tempColor = vec4(outFunc(i), outFunc(i+1), outFunc(i+2), outFunc(i+3));
				}`,
			sf:`#version 300 es
				precision highp float;
				flat in vec4 tempColor;
				layout(location = 0) out vec4 result;
				void main(){
					result = tempColor; //copy from sv
				}`
		}).result.get();
		console.log('tenThousandFloatsOut='+[...tenThousandFloatsOut].map((x,i)=>('['+i+']='+x)).join(', '));
		let correct5678 = 5678*5678;
		let observed5678 = tenThousandFloatsOut[5678];
		if(correct5678 != observed5678){
			throw 'correct5678='+correct5678+' observed5678='+observed5678;
		}
		console.log('tenThousandFloatsOut test pass');
		
		
		console.log('START test testMatmulAC');
		let sizeA = 1024;
		let sizeB = 1024;
		let sizeC = 1024;
		let flopsPerMatmul = sizeA*sizeB*sizeC*2; //*2 cuz its add and multiply.
		
		/*let sizeA = 8;
		let sizeB = 8;
		let sizeC = 8;
		*/
		let matAB = new Float32Array(sizeA*sizeB);
		let matBC = new Float32Array(sizeB*sizeC);
		for(let i=0; i<matAB.length; i++) matAB[i] = ((i*i)%117)+29;
		for(let i=0; i<matBC.length; i++) matBC[i] = i+3;
		let matCB = vm.float32ArrayTranspose(matBC,sizeB,sizeC);
		let correct_testMatmulAC = new Float32Array(sizeA*sizeC);
		for(let a=0; a<sizeA; a++){
			for(let c=0; c<sizeC; c++){
				let dotProd = 0;
				for(let b=0; b<sizeB; b++){
					dotProd += matAB[a*sizeB+b]*matBC[b*sizeC+c];
				}
				correct_testMatmulAC[a*sizeC+c] = dotProd;
			}
		}
		console.log('testMatmulAC matAB and matBC created');
		let matABTensor = Lamgl(matAB,[sizeA,sizeB/4,4]);
		let matCBTensor = Lamgl(matCB,[sizeC,sizeB/4,4]);
		console.log('matABTensor='+matABTensor);
		console.log('matCBTensor='+matCBTensor);
		
		
		
		
		
		
		
		
		
		
		
		
		
		
		//TODO use "in vec2 XY; //triggers quad/rectangle/twoTriangles geometry, dont use gl_ VertexID."
		
		
		
		
		
		
		
		
		
		
		
		
		
		
		
		
		for(let repeat_testMatmulAC4=0; repeat_testMatmulAC4<10; repeat_testMatmulAC4++){
			let copyToCpuInMatmulTest = repeat_testMatmulAC4<5 || repeat_testMatmulAC4==9; //so we see its speed without that in later loops
			console.log('r='+repeat_testMatmulAC4+' copyToCpuInMatmulTest='+copyToCpuInMatmulTest);
			/*console.log('repeat_testMatmulAC4='+repeat_testMatmulAC4);
			console.log('matABTensor.get()[55]='+matABTensor.get()[55]); //TODO optimize: remove this its doing an extra gpu call
			console.log('matCBTensor.get()[55]='+matCBTensor.get()[55]); //TODO optimize: remove this its doing an extra gpu call
			matABTensor.get()[55]=129 Lamgl_036.html:1211:12
			matCBTensor.get()[55]=28163 Lamgl_036.html:1212:12
			matABTensor.get()[55]=129 Lamgl_036.html:1211:12
			matCBTensor.get()[55]=28163
			so the data is still in them.
			*/
			let testMatmulAC4_timeStart = vm.time();
			let observed_testMatmulAC4 = null;
			let observed_testMatmulAC4_map = null;
			try{
				let testMatmulAC4_sh = [sizeA, sizeC/4, 4];
				observed_testMatmulAC4_map = Lamgl({
					sh: testMatmulAC4_sh,
					sv: `#version 300 es
						precision highp float;
						const int height = ${testMatmulAC4_sh[0]};
						const int width = ${testMatmulAC4_sh[1]};
						const int sizeA = ${sizeA};
						const int sizeBOver4 = ${sizeB/4};
						const int sizeC = ${sizeC};
						uniform sampler2D matAB;
						uniform sampler2D matCB;
						flat out vec4 tempColor;
						void main(){
							int idy = gl_VertexID / width; // row (A)
							int idx = gl_VertexID % width; // column block (C/4)
							vec4 sums = vec4(1.); //vec4 sums = vec4(0);
							for (int b=0; b<sizeBOver4; b++){
								vec4 mul = texelFetch(matAB,ivec2(b,idy),0);
								sums += vec4(
									dot(mul,texelFetch(matCB,ivec2(b,idx*4+0),0)),
									dot(mul,texelFetch(matCB,ivec2(b,idx*4+1),0)),
									dot(mul,texelFetch(matCB,ivec2(b,idx*4+2),0)),
									//Did "vec4 sums = vec4(1.);" then "result = tempColor-1.;" instead of:
									//*1.0000001 avoid returning all 0s, force it to to do some calculation
									//thats not from the textures, cuz the glsl optimizer is buggy.
									//dot(mul,texelFetch(matCB,ivec2(b,idx*4+3),0))*1.000001
									dot(mul,texelFetch(matCB,ivec2(b,idx*4+3),0))
								);
							}
							tempColor = sums;
							gl_Position = vec4((float(idx)+.5)/float(width)*2.-1.,
								(float(idy)+.5)/float(height)*2.-1., 0., 1.0);
							gl_PointSize = 1.;
						}`,
					sf: `#version 300 es
						precision highp float;
						flat in vec4 tempColor;
						layout(location = 0) out vec4 result;
						void main() {
							//result = tempColor;
							//result = tempColor/1.000001; //undo *1.0000001 (glsl optimizer bug)
							result = tempColor-1.; //undo +1 (glsl optimizer bug)
						}`,
					matAB: matABTensor,
					matCB: matCBTensor,
				});

				console.log('observed_testMatmulAC4_map='+observed_testMatmulAC4_map);
				if(copyToCpuInMatmulTest){
					observed_testMatmulAC4 = observed_testMatmulAC4_map.result.get();
					//FIXME what kind of transpose-like op goes here? let observed_testMatmulAC = vm.float32ArrayTranspose(observed_testMatmulAC4,size
					/*let cor = [...correct_testMatmulAC];
					for(let i=0; i<1000; i++){
						let ind = cor.indexOf(observed_testMatmulAC[i]);
						console.log('i='+i+' ind='+ind);
					}*/
					let cor = [...correct_testMatmulAC];
					let obs4 = [...observed_testMatmulAC4];
					for(let i=0; i<Math.min(100,correct_testMatmulAC.length); i++){
						console.log('i='+i+' cor='+correct_testMatmulAC[i]+'@'+obs4.indexOf(correct_testMatmulAC[i])+' obs4='+observed_testMatmulAC4[i]+'@'+cor.indexOf(observed_testMatmulAC4[i]));
					}
					let epsilon = (.3*sizeB)**2; //FIXME?
					vm.testNearEqualFloatArrays(correct_testMatmulAC, observed_testMatmulAC4, epsilon, 'testMatmulAC_r'+repeat_testMatmulAC4);
					//vm.testNearEqualFloatArrays(correct_testMatmulAC, observed_testMatmulAC, .00001, 'testMatmulAC_r'+repeat_testMatmulAC4);
					//let matCB = vm.float32ArrayTranspose(matBC,sizeB,sizeC);
					/*
					console.log('testMatmulAC4 test code incompletely written. todo fix it.');
					for(let i=0; i<32; i++) console.log('i='+i+' val='+observed_testMatmulAC4[i]);
					let numNonzero_observed_testMatmulAC4 = 0;
					for(let i=0; i<observed_testMatmulAC4.length; i++) if(observed_testMatmulAC4[i]) numNonzero_observed_testMatmulAC4++;
					console.log('numNonzero_observed_testMatmulAC4='+numNonzero_observed_testMatmulAC4);
					vm.testNearEqualFloatArrays(correct_testMatmulAC, observed_testMatmulAC4, .00001, 'testMatmulAC_r'+repeat_testMatmulAC4);
					*/
				}
			}finally{
				let secs = vm.time()-testMatmulAC4_timeStart;
				let flopPerSec = flopsPerMatmul/secs;
				console.log('repeat_testMatmulAC4='+repeat_testMatmulAC4+' testMatmulAC4 secs='+secs+' gigaflopPerSec(TODO get this up to 100 like in TinyGLSL)='+(flopPerSec/1e9)+' observed_testMatmulAC4.length='+(observed_testMatmulAC4?observed_testMatmulAC4.length:'undefined'));
				if(observed_testMatmulAC4_map) for(let k in observed_testMatmulAC4_map){
					let val = observed_testMatmulAC4_map[k];
					if(val instanceof vm.Tensor){
						val.free(); //return WebGLTexture to pool
					}
				}
			}
		}
		
		/* ===========================================================
			 NEW TEST â€“ geometry chosen implicitly via `in vec2 XY;`
			 Expectation: Lamgl must detect the attribute name, switch
			 to â€œtwo-triangle quadâ€ geometry, fill a 40 Ã— 30 tensor,
			 and give us	 value = 1000*y + x	 at each pixel.
			 ===========================================================*/
		{
			const H = 30, W = 40;				 // small so we can eyeball failures
			const quadTest1 = Lamgl({
				sh: [H, W, 4],
				sv: `#version 300 es
					 precision highp float;
					 in vec2 XY; //triggers quad/rectangle/twoTriangles geometry, dont use gl_ VertexID.
					 void main (){
						 gl_Position = vec4(XY, 0., 1.); //pass-through clip-space
					 }`,

				sf: `#version 300 es
					//fragment: encode 1000*y + x into .r
					 precision highp float;
					 layout(location=0) out vec4 result;
					 void main () {
						 int x = int(gl_FragCoord.x) - 0;	 // 0..W-1
						 int y = int(gl_FragCoord.y) - 0;	 // 0..H-1
						 result = vec4(float(1000*y + x), 0.0, 0.0, 1.0);
					 }`
			});
			//pull back to CPU and verify
			const data = quadTest1.result.get(); //Float32Array
			let ok = true;
			for (let y = 0; y < H; ++y) {
				for (let x = 0; x < W; ++x) {
					const i = (y*W + x) * 4;
					const expected = 1000*y + x;
					if (data[i] !== expected) {
						console.error(`quadTest1 mismatch at (x=${x}, y=${y}): `
										+ `got ${data[i]}, expected ${expected}`);
						ok = false;
						break;
					}
				}
				if (!ok) break;
			}
			if (!ok) throw 'quadTest failed â€“ Lamgl did not switch to QUAD geometry';
			console.log('quadTest passed â€“ Lamgl QUAD geometry ok');
		}
		/*2025-6-25-546pET[
		Test pass, one vec4
		bellsack145_todoForkingFrom142Cuz(gl_VertexID)IsSlowInBellsackRaytracingSoGoingBackTo2Triangles.html:1079 Test pass, testD
		bellsack145_todoForkingFrom142Cuz(gl_VertexID)IsSlowInBellsackRaytracingSoGoingBackTo2Triangles.html:1197 tenThousandFloatsOut test pass
		bellsack145_todoForkingFrom142Cuz(gl_VertexID)IsSlowInBellsackRaytracingSoGoingBackTo2Triangles.html:1079 Test pass, testMatmulAC_r0
		bellsack145_todoForkingFrom142Cuz(gl_VertexID)IsSlowInBellsackRaytracingSoGoingBackTo2Triangles.html:1079 Test pass, testMatmulAC_r1
		bellsack145_todoForkingFrom142Cuz(gl_VertexID)IsSlowInBellsackRaytracingSoGoingBackTo2Triangles.html:1079 Test pass, testMatmulAC_r2
		bellsack145_todoForkingFrom142Cuz(gl_VertexID)IsSlowInBellsackRaytracingSoGoingBackTo2Triangles.html:1079 Test pass, testMatmulAC_r3
		bellsack145_todoForkingFrom142Cuz(gl_VertexID)IsSlowInBellsackRaytracingSoGoingBackTo2Triangles.html:1079 Test pass, testMatmulAC_r4
		bellsack145_todoForkingFrom142Cuz(gl_VertexID)IsSlowInBellsackRaytracingSoGoingBackTo2Triangles.html:1079 Test pass, testMatmulAC_r9
		bellsack145_todoForkingFrom142Cuz(gl_VertexID)IsSlowInBellsackRaytracingSoGoingBackTo2Triangles.html:1406 quadTest passed â€“ Lamgl QUAD geometry ok
		]*/
		
		{
			const H = 30, W = 40;
			const quadTest2SmallerUsingDefaultSvVersionAndPrecision = Lamgl({
				sh: [H, W, 4],
				sf: `out vec4 result;
					void main(){
						int x = int(gl_FragCoord.x); //0..W-1
						int y = int(gl_FragCoord.y); //0..H-1
						result = vec4(float(1000*y + x), 0., 0., 1.);
					}`
			});
			//pull back to CPU and verify
			const data = quadTest2SmallerUsingDefaultSvVersionAndPrecision.result.get(); //Float32Array
			let ok = true;
			for (let y = 0; y < H; ++y) {
				for (let x = 0; x < W; ++x) {
					const i = (y*W + x) * 4;
					const expected = 1000*y + x;
					if (data[i] !== expected) {
						console.error(`quadTest2 mismatch at (x=${x}, y=${y}): `
										+ `got ${data[i]}, expected ${expected}`);
						ok = false;
						break;
					}
				}
				if (!ok) break;
			}
			if (!ok) throw 'quadTest2 failed â€“ Lamgl did not switch to QUAD geometry';
			console.log('quadTest2 passed â€“ You dont have to give sv/vertexShaderCode, #version, or precision, just use Lamgl defaults.');
		}
		
		//Lamgl.testDisplay(true,Lamgl.time()); //FIXME remove this cuz its UI stuff
		
		vm.testInstances()
		vm.testdepthbuffer()
		console.log('END Lamgl.doBasicTests()');
	};
	
	vm.Tensor.prototype.copyTo = function(canvas,optionalLamglParams){
		if(canvas != vm.glCanv){
			Todo('also support copying (slower) to other canvases than vm.glCanv aka Lamgl.glCanv. Its built into WebGL2 that if you give null as FrameBuffer, it writes to the canvas that WebGL2 was made from. To copy to another canvas youd have to copy from that canvas to another one or on some other path.');
		}
		if(this.sh.length != 3){
			Err('this.sh.length='+this.sh.length+' but expected [height, width, 4]');
		}
		let [h, w, ch] = this.sh;
		vm.setCanvasSize(canvas, h, w);
		Lamgl({
			...(optionalLamglParams||{}),
			sh: this.sh,
			sv: `#version 300 es
				//sv tensor.copyTo for tensor.display() to canvas
				void main() {
					int id = gl_VertexID; //TODO use in, vec2, XY; but without the commas, instead of gl_VertexID, cuz might be faster.
					int idx = id % ${w};
					int idy = id / ${w};
					float x = (float(idx) + 0.5) / float(${w});
					float y = (float(idy) + 0.5) / float(${h});
					gl_Position = vec4(x * 2.0 - 1.0, y * 2.0 - 1.0, 0.0, 1.0);
					gl_PointSize = 1.0;
				}
			`,
			sf: `#version 300 es
				//sf tensor.copyTo for tensor.display() to canvas
				precision highp float;
				uniform sampler2D tex;
				out vec4 outColor;
				void main() {
					ivec2 uv = ivec2(gl_FragCoord.xy);
					outColor = texelFetch(tex, uv, 0);
				}
			`,
			tex: this,
			sc: true, //output to Lamgl.glCanv aka vm.glCanv, the canvas that the WebGL2 was made from.
		});
	};
	
	vm.Tensor.prototype.display = function(optionalLamglParams){
		let canvas = vm.glCanv;
		vm.putCanvasInDomOnce(canvas);
		this.copyTo(canvas,optionalLamglParams);
	};
	
	vm.putCanvasInDomOnce = function(canvas){ //does nothing if the canvas is already in the dom. Normally called on Lamgl.glCanv aka vm.glCanv
		if(!document.body.contains(canvas)){
			canvas.style.position = 'fixed';
			canvas.style.left = '0px';
			canvas.style.top = '0px';
			canvas.style.width = '100%';
			canvas.style.height = '100%';
			canvas.style.zIndex = '-10'; // behind most content
			canvas.style.border = 'none';
			document.body.appendChild(canvas);
		}
		return canvas;
	};
	
	vm.setCanvasSize = function(canvas, h, w){
		if(canvas.width !== w || canvas.height !== h){
			canvas.width = w;
			canvas.height = h;
		}
	};
	
	vm.testDisplay = (isSparse, isDetailedLog, time)=>{
		console.log('Start testDisplay');
		let t = time || vm.time();
		const height = 400, width = 300;
		let tSmall = t%86400; //cuz float64 time cast to float32 loses the part of time that changes fast enuf to see
		let mapOut = Lamgl({
			sh: [height, width, 4],
			tSmall: tSmall,
			sv: `#version 300 es
				precision highp float;
				const int height = ${height};
				const int width = ${width};
				out vec2 uv;
				${isSparse ? '//sparsePoints' : 'in vec2 XY; //twoTriangles'}
				//const float tSmall = ${vm.jsNumToGlslFloat(tSmall)}; //TODO do this in uniform so Lamgl doesnt compile again every time
				void main(){
					${isSparse?
						`int idy = gl_VertexID / width;
						int idx = gl_VertexID % width;
						uv = vec2(float(idx)/float(width), float(idy)/float(height));
						gl_Position = vec4((float(idx)+.5)/float(width)*2. - 1.,
											(float(idy)+.5)/float(height)*2. - 1., 0., 1.);
						gl_PointSize = 1.0;`
						:
						`uv = XY * 0.5 + 0.5;
						gl_Position = vec4(XY, 0.0, 1.0);`
					}
				}`,
			sf: `#version 300 es
				precision highp float;
				uniform float tSmall;
				layout(location = 0) out vec4 outColor;
				in vec2 uv;
				void main(){
					float r = 0.5 + 0.5 * sin(sin(tSmall*.567) + uv.x * 20.0 + uv.y * 10.0);
					float g = 0.5 + 0.5 * cos(tSmall+cos(tSmall*1.876-uv.x*r) + uv.y * 30.0 - uv.x * 5.0);
					float b = 0.5 + 0.5 * sin(uv.x * 40.0 + uv.y * 40.0);
					//tempColor = vec4(1., .5, .4, 1.0);
					outColor = vec4(r, g, b, 1.0);
				}`,
		});
		
		let tensorOut = mapOut.outColor;
		if(!tensorOut){
			Err('No tensorOut');
		}
		console.log('tensorOut.sh='+JSON.stringify(tensorOut.sh));
		if(isDetailedLog){
			let floats = tensorOut.get();
			if(floats.length != height*width*4){
				Err('floats.length='+floats.length+' but expected height*width*4='+(height*width*4));
			}
			console.log('testDisplay contents: ');
			let countNonzeros = 0;
			for(let y=0; y<height; y++){
				let line = '';
				for(let x=0; x<width; x++){
					line += ' '
					for(let c=0; c<4; c++){
						if(c) line += ',';
						let f = floats[(y*width+x)*4+c];
						if(f) countNonzeros++;
						line += f;
					}
				}
				console.log(line);
			}
			if(!countNonzeros){
				Err('testDisplay, all '+floats.length+' floats from GPU are 0');
			}
		}
		//uses {sc:true} to output to canvas, that canvas being Lamgl.glCanv, and resizes if needed to match tensor size
		//and put that canvas in dom tree if its not already. It appears behind most dom stuff already on screen, acting as a background by canvas.style['z-index'], so u can put checkboxes, textareas, etc in front of it easily.
		
		/*
		let randomIn = new Float32Array(height*width*4); //make it up in CPU to show what random bits looks like 1 bit per pixel white or black.
		for(let i=0; i<height*width; i++){
			let bright = Math.random()<.5 ? 0 : 1;
			randomIn[i*4] = randomIn[i*4+1] = randomIn[i*4+2] = bright;
		}
		tensorOut = Lamgl(randomIn, tensorOut.sh);
		*/

		tensorOut.display();
	};

	return vm.Lamgl;
	//requestAnimationFrame(() => { Lamgl.doBasicTests(); });
})();
