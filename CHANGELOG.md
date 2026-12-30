# Changelog

## [1.20.2](https://github.com/croll83/companion/compare/the-companion-v1.20.1...the-companion-v1.20.2) (2026-12-30)


### Bug Fixes

* **claude:** link confirmed session messages and recognize command lifecycle events ([26e9628](https://github.com/croll83/companion/commit/26e96287626807de19e7fe987985cec9d89d95fe))
* **claude:** link confirmed session messages and recognize command lifecycle events ([cf5fd68](https://github.com/croll83/companion/commit/cf5fd68a46741e37beea30a6aea9ac38c429fc26))

## [1.20.1](https://github.com/croll83/companion/compare/the-companion-v1.20.0...the-companion-v1.20.1) (2026-12-23)


### Bug Fixes

* **router-mcp:** give the text of a multiple-choice question in needs_input ([1765cd5](https://github.com/croll83/companion/commit/1765cd5143ade3e91d5a3d44b2404bd99a1e44f8))
* **router-mcp:** give the text of a multiple-choice question in needs_input ([c367852](https://github.com/croll83/companion/commit/c3678523ccde91fe6e708bb990f731654c4fd35e))

## [1.20.0](https://github.com/croll83/companion/compare/the-companion-v1.19.1...the-companion-v1.20.0) (2026-12-22)


### Features

* **models:** add Claude Opus 5.6 and Sonnet 5.6, Opus 5.6 becomes the default ([638a9f4](https://github.com/croll83/companion/commit/638a9f4e980ab769aeae5ffeebc2aef5627040a8))
* **models:** add Claude Opus 5.6 and Sonnet 5.6, Opus 5.6 becomes the default ([0469b8a](https://github.com/croll83/companion/commit/0469b8a3c993f7a7a8cb644ca2c0297cf8635767))

## [1.19.1](https://github.com/croll83/companion/compare/the-companion-v1.19.0...the-companion-v1.19.1) (2026-12-18)


### Bug Fixes

* **auth:** localhost bypass only for direct requests from this machine ([64f5b26](https://github.com/croll83/companion/commit/64f5b2668dfdcd41d5b8947d45a9562d85e104aa))
* **auth:** localhost bypass only for this machine's own requests, not web pages ([86451f5](https://github.com/croll83/companion/commit/86451f508c54b3c9c5133e2b5858641b79e84865))
* **auth:** no localhost bypass for requests relayed by a local reverse proxy ([f90265b](https://github.com/croll83/companion/commit/f90265bfac5f04bd2d09007b45fde29d0f30c19f))

## [1.19.0](https://github.com/croll83/companion/compare/the-companion-v1.18.0...the-companion-v1.19.0) (2026-12-18)


### Features

* **android:** let Meta Display wrap and scroll chat paragraphs ([b1d8bfc](https://github.com/croll83/companion/commit/b1d8bfc5e2574d982f61d06c30e022493a2fc244))
* **android:** let Meta Display wrap and scroll chat paragraphs ([3ead4d7](https://github.com/croll83/companion/commit/3ead4d78d8939ed85abfed9063fae415931e7395))
* **android:** style display actions for reading, dictation and lists ([357918a](https://github.com/croll83/companion/commit/357918a9c9076676773744ed3d9f0ad1a74d140a))
* **android:** style display actions for reading, dictation and lists ([0e4dd45](https://github.com/croll83/companion/commit/0e4dd45b50b1c5b22aa2330fe35a996d47a82de9))
* **codex:** check that an updated Codex CLI starts, and go back if it does not ([6f111ec](https://github.com/croll83/companion/commit/6f111ecc5b85e5b97939199a1013de463938241a))
* **router:** router MCP for assistants on the tailnet ([a23a8c2](https://github.com/croll83/companion/commit/a23a8c2c6c82c2168b74617e037727feae651d1d))
* **router:** router MCP for assistants on the tailnet ([4aa4478](https://github.com/croll83/companion/commit/4aa44786f54eb6c36cab5e718a4e76d3a019a0d2))


### Bug Fixes

* **android:** isolate glasses voice launches and confirm list navigation ([4285a03](https://github.com/croll83/companion/commit/4285a039bfbf87e4a09c6c5759dec4cb2e1aaac3))
* **android:** isolate glasses voice launches and confirm list navigation ([5b4c289](https://github.com/croll83/companion/commit/5b4c28968868025260054a36af120e3249ed9a99))
* **android:** reduce display latency and restore navigation and voice relaunch ([e89b56f](https://github.com/croll83/companion/commit/e89b56f5cf0b1fe343c6688329238f73453f3aca))
* **android:** reduce display latency and restore navigation and voice relaunch ([4420aa5](https://github.com/croll83/companion/commit/4420aa59884c736c3de8f56a4d7d8ef0a20970c9))
* **android:** separate native display controls and improve reading spacing ([c7cbbba](https://github.com/croll83/companion/commit/c7cbbbac816a7a19e478503c9ea90be7aae36f2d))
* **codex:** keep the conversation across relaunches and check CLI updates before using them ([9a7ba4a](https://github.com/croll83/companion/commit/9a7ba4a498be846b8132b2a79dda75c5b3234d77))
* **codex:** one relaunch at a time, and never swap a conversation for an empty one ([b31e1ad](https://github.com/croll83/companion/commit/b31e1ad9c22dfccaa81a65d90c50b655d746b27c))
* **codex:** start again on codex-cli 0.178 and keep the conversation when a launch fails ([0cda783](https://github.com/croll83/companion/commit/0cda783c59994e3a115846ca15f860ed241b1ca4))
* **codex:** start again on codex-cli 0.178 and keep the conversation when a launch fails ([3f73e47](https://github.com/croll83/companion/commit/3f73e4775aa4d04af86a1badb0125f812c953ccb))
* **router:** answers from the right turn, bounded tickets, tighter settings access ([8601cdb](https://github.com/croll83/companion/commit/8601cdb15de184d0b32e06e6c1135dbc83baa855))
* **router:** whole-turn replies flagged mixed, relaunch for stuck queues, fair rate limits ([cb1fceb](https://github.com/croll83/companion/commit/cb1fceb6a37475759d65428f83c0103671a1ad71))

## [1.18.0](https://github.com/croll83/companion/compare/the-companion-v1.17.1...the-companion-v1.18.0) (2026-12-15)


### Features

* **android:** add a color Home, compact sessions and full-page reading on glasses ([0a31ce3](https://github.com/croll83/companion/commit/0a31ce35db2684f00fee3083ba610df3a76efe6c))
* **android:** add a web client with push alerts and a signed app chat interface ([ce9126b](https://github.com/croll83/companion/commit/ce9126bc5b17e40fda77e8dd323ea1e9fe7da1f5))
* **android:** add a web client with push alerts and a signed app chat interface ([3830bfe](https://github.com/croll83/companion/commit/3830bfe9fcb09437cee5763ede5181ce53070b49))
* **android:** expand reply previews and target glasses notification actions ([4dc0495](https://github.com/croll83/companion/commit/4dc0495d1b729b52bcbe4736fbccc7de4f27cd42))
* **android:** expand reply previews and target glasses notification actions ([9b842d7](https://github.com/croll83/companion/commit/9b842d7c1a60b462b1b0b167ce2bd173e3bac2b2))
* **android:** group display sessions and style conversation cards ([63c505d](https://github.com/croll83/companion/commit/63c505d6ec5271d8b26f50f56191149e70d95121))
* **android:** group glasses sessions by domain and support longer dictation ([cb6e66a](https://github.com/croll83/companion/commit/cb6e66a9699814ab495ad45d71f58ab4fe5328e8))
* **android:** group glasses sessions by domain and support longer dictation ([da28424](https://github.com/croll83/companion/commit/da28424bf62ee9abaca8d7d1a86eae7a820b7620))
* **android:** improve chat reading on Meta Display ([44ae3b2](https://github.com/croll83/companion/commit/44ae3b24b0a3da4d2f3a8057fa6cab58c8620fc7))
* **android:** improve session navigation and reading on glasses ([206f2d7](https://github.com/croll83/companion/commit/206f2d7c5fb3d25ff6f75f9de4fa10943b546c0e))
* **android:** prepare replies for Italian text to speech on glasses ([5772502](https://github.com/croll83/companion/commit/577250235f042dca8d9c4240f625d0d0cf53e848))
* **android:** prepare replies for Italian text to speech on glasses ([4e61292](https://github.com/croll83/companion/commit/4e61292eda19791bb0e89cb48f1497bfd257a349))
* **android:** read and reply to sessions on Meta Ray-Ban Display ([0376128](https://github.com/croll83/companion/commit/0376128842280698f56180686d7c7ffd62505832))
* **android:** read and reply to sessions on Meta Ray-Ban Display ([df7821a](https://github.com/croll83/companion/commit/df7821af3f450e9363af258886de3a6af6594549))
* **android:** render color carousels and a full-page reader on glasses ([79b2a37](https://github.com/croll83/companion/commit/79b2a37ff45179d01aff36c432e04a02482ebc58))
* **android:** show session titles and short reply previews in notifications ([bfb522f](https://github.com/croll83/companion/commit/bfb522fff09d0634aba7db49474b42aa60a35973))
* **android:** show session titles and short reply previews in notifications ([a0731b8](https://github.com/croll83/companion/commit/a0731b8f8ef5d5fe6c47b6b0900a82f1f65dc965))
* **android:** wrap glasses chat by word and format compact reading pages ([d12aaf5](https://github.com/croll83/companion/commit/d12aaf59815e888c779e85135977ea3b2c064254))
* **web:** show backend logos and animate active replies ([15a23cb](https://github.com/croll83/companion/commit/15a23cb126860597d7a5ba0881559e2acfb7d036))
* **web:** show backend logos and animate active replies ([e09a0c5](https://github.com/croll83/companion/commit/e09a0c52a61ebd49a0bd25aa43d4bb62719cbe0c))


### Bug Fixes

* **android:** defer reading Firebase settings until first device unlock ([d2a1164](https://github.com/croll83/companion/commit/d2a11649958c208ea243137606a45c14589090b6))
* **android:** keep glasses behind the explicit notification action ([f5e9b7a](https://github.com/croll83/companion/commit/f5e9b7aa14547c353f3ab08f69eca41024063435))
* **android:** open reply notifications on the phone by default ([930b858](https://github.com/croll83/companion/commit/930b858146988c51e19f15c251fa9d095e61533a))
* **android:** save file viewer downloads with the system picker ([d84d6ea](https://github.com/croll83/companion/commit/d84d6ea029d48e21a3f0a927fb4059d3521b8aa1))
* **android:** save file viewer downloads with the system picker ([77db774](https://github.com/croll83/companion/commit/77db7745ed097dd8a6e0411b21d9865d094c76d5))
* **android:** send notifications to the client Firebase project ([ea5fc20](https://github.com/croll83/companion/commit/ea5fc205a3fd296a0d8bfecde02829643a12d122))
* **android:** validate Meta registration settings and request Bluetooth first ([17e4b2d](https://github.com/croll83/companion/commit/17e4b2de71e150cfb7eda60b0bd434935c61e356))
* **android:** validate Meta registration settings and request Bluetooth first ([c25e550](https://github.com/croll83/companion/commit/c25e550d7a43d48216b99e7e649a5da2757f138d))

## [1.17.1](https://github.com/croll83/companion/compare/the-companion-v1.17.0...the-companion-v1.17.1) (2026-12-11)


### Bug Fixes

* **composer:** model and effort menus opened invisibly on mobile ([1521e48](https://github.com/croll83/companion/commit/1521e48e3575886989a9d0a30c65eac25f24fb3e))
* **composer:** model and effort menus opened invisibly on mobile ([370d62e](https://github.com/croll83/companion/commit/370d62e944dd165bbe34e3362b95799672c943f3))

## [1.17.0](https://github.com/croll83/companion/compare/the-companion-v1.16.0...the-companion-v1.17.0) (2026-12-11)


### Features

* **chat:** tap to copy inline code, Copy in file preview, Quote selected text ([935f291](https://github.com/croll83/companion/commit/935f291f4ff3946e17eadad78cf58fc94ac6e027))
* **chat:** tap to copy inline code, Copy in file preview, Quote selected text ([827f81a](https://github.com/croll83/companion/commit/827f81a8302256062a1272c8db0fab195dbd8e38))


### Bug Fixes

* **chat:** Quote button out of the drag's way, aligned quote colors, safer inline copy ([920a9b7](https://github.com/croll83/companion/commit/920a9b7cdf396f2d85a45e6c9721a4ccac9441fa))
* **mcp:** answer MCP elicitations, per server, instead of hanging ([bbfa68a](https://github.com/croll83/companion/commit/bbfa68a464ef2b1ccb98c8dba13deafd12fb146c))
* **mcp:** answer MCP elicitations, per server, instead of hanging ([65121c8](https://github.com/croll83/companion/commit/65121c83361228f79024b84ffd5a016f6530d679))

## [1.16.0](https://github.com/croll83/companion/compare/the-companion-v1.15.0...the-companion-v1.16.0) (2026-12-11)


### Features

* **composer:** side question panel with its own field, + next to send on mobile ([bed5648](https://github.com/croll83/companion/commit/bed5648b7f050b360eb40225efe97558e21954a3))
* **composer:** side question panel with its own field, + next to send on mobile ([974a213](https://github.com/croll83/companion/commit/974a213563bee4cedb096aab5dde7e831a2aa69b))


### Bug Fixes

* **claude:** the prompt suggestions switch beats an inherited environment ([36c2b55](https://github.com/croll83/companion/commit/36c2b557a21c77682c6805a41bcd426bc34d4e8a))

## [1.15.0](https://github.com/croll83/companion/compare/the-companion-v1.14.0...the-companion-v1.15.0) (2026-12-10)


### Features

* **composer:** attach any file, from desktop as from mobile ([a3f6c04](https://github.com/croll83/companion/commit/a3f6c041f6598165ef1efa7c299f2f9557f9c5f8))
* **composer:** attach any file, from desktop as from mobile ([ce7964b](https://github.com/croll83/companion/commit/ce7964b6b8571d715404e5be395a833dc94660e8))

## [1.14.0](https://github.com/croll83/companion/compare/the-companion-v1.13.0...the-companion-v1.14.0) (2026-12-10)


### Features

* **chat:** side questions with /btw, for Claude and Codex ([0c5c0ed](https://github.com/croll83/companion/commit/0c5c0ed85256569e6b3c452dadbea2bf75c70252))
* **chat:** side questions with /btw, for Claude and Codex ([ea2870b](https://github.com/croll83/companion/commit/ea2870b7e6a3bada3812b1e60aa89067262d230d))
* **claude:** show prompt suggestions, with a switch in Settings ([a939b73](https://github.com/croll83/companion/commit/a939b730e7c454cab14f4961fadcfa6aad908e48))
* **claude:** show prompt suggestions, with a switch in Settings ([e125993](https://github.com/croll83/companion/commit/e125993fa0e01e8268c48cba4e7ac9e311e368eb))

## [1.13.0](https://github.com/croll83/companion/compare/the-companion-v1.12.2...the-companion-v1.13.0) (2026-12-10)


### Features

* **codex:** keep the Codex CLI up to date and know its protocol ([973952c](https://github.com/croll83/companion/commit/973952c867181ee05dcad3632adc755a951772ee))
* **codex:** keep the Codex CLI up to date and know its protocol ([4a33388](https://github.com/croll83/companion/commit/4a3338899b2f54478625ee809f4f2a3018d1dad8))

## [1.12.2](https://github.com/croll83/companion/compare/the-companion-v1.12.1...the-companion-v1.12.2) (2026-12-10)


### Bug Fixes

* **codex:** know the notifications codex-cli 0.175 sends ([14fe6fe](https://github.com/croll83/companion/commit/14fe6fe98cba50aa873156306b7dc15705d1c4aa))
* **codex:** know the notifications codex-cli 0.175 sends ([4540bc6](https://github.com/croll83/companion/commit/4540bc6e70c496a2e12b1730a3b3cfa91f39be03))

## [1.12.1](https://github.com/croll83/companion/compare/the-companion-v1.12.0...the-companion-v1.12.1) (2026-12-06)


### Bug Fixes

* **service:** keep the service running when a child runs out of memory ([d579d5b](https://github.com/croll83/companion/commit/d579d5b0031fcacc369f6893e138803e12598e71))
* **service:** keep the service running when a child runs out of memory ([bdffe6e](https://github.com/croll83/companion/commit/bdffe6ed69af2fa9119c4138bc0febc146f9295c))

## [1.12.0](https://github.com/croll83/companion/compare/the-companion-v1.11.2...the-companion-v1.12.0) (2026-11-20)


### Features

* **composer:** scale large photos down before sending them ([f1a3a3e](https://github.com/croll83/companion/commit/f1a3a3eb119ad8f2177374413e7a69cf4c1026b7))
* **composer:** scale large photos down before sending them ([6a55d50](https://github.com/croll83/companion/commit/6a55d50acea00751f43a780787a5b1b2cf251542))

## [1.11.2](https://github.com/croll83/companion/compare/the-companion-v1.11.1...the-companion-v1.11.2) (2026-11-13)


### Bug Fixes

* **brains:** give each memory sync send minutes, not 30 seconds ([916c6ea](https://github.com/croll83/companion/commit/916c6ea8516fab31723c3eaa4975f658c38f2105))
* **brains:** give each memory sync send minutes, not 30 seconds ([e22acf7](https://github.com/croll83/companion/commit/e22acf7f2777e3101f87328e4d94eaacdfe8ff43))

## [1.11.1](https://github.com/croll83/companion/compare/the-companion-v1.11.0...the-companion-v1.11.1) (2026-11-13)


### Bug Fixes

* **chat:** show images from disk and keep attachments after a reload ([7c225db](https://github.com/croll83/companion/commit/7c225db976c7087c7509b6c7a2b2e92214eec5ae))
* **chat:** show images from disk and keep attachments after a reload ([181e81d](https://github.com/croll83/companion/commit/181e81d58719c16913b9e7dbdb08fae9e36f5f74))

## [1.11.0](https://github.com/croll83/companion/compare/the-companion-v1.10.1...the-companion-v1.11.0) (2026-11-12)


### Features

* **brains:** send the domains' memory to their brain every night ([d34662d](https://github.com/croll83/companion/commit/d34662df755ae29c39599f8394f89fb4cfbb2ef3))
* **brains:** send the domains' memory to their brain every night ([4609c1c](https://github.com/croll83/companion/commit/4609c1c6f7657b2d000db5dbbdf7dd6db891cccb))

## [1.10.1](https://github.com/croll83/companion/compare/the-companion-v1.10.0...the-companion-v1.10.1) (2026-11-11)


### Bug Fixes

* **update:** offer the highest release, not the first one GitHub lists ([023b5b1](https://github.com/croll83/companion/commit/023b5b1abb7ef9436ad135ba6ebb3ae677e9097e))
* **update:** offer the highest release, not the first one GitHub lists ([8991f7a](https://github.com/croll83/companion/commit/8991f7a996949ac83127d2f538268617faafedea))

## [1.10.0](https://github.com/croll83/companion/compare/the-companion-v1.9.0...the-companion-v1.10.0) (2026-11-11)


### Features

* **telegram:** voice notes reach the session as transcripts ([5bde1f7](https://github.com/croll83/companion/commit/5bde1f78a6c0a08f335d45c153341d7691463520))
* **telegram:** voice notes reach the session as transcripts ([754cda7](https://github.com/croll83/companion/commit/754cda7ed5ea52c8f2ef49f8cd18e374845a6e1d))


### Bug Fixes

* **telegram:** bind and answer in a forum group's General topic ([bbc69a0](https://github.com/croll83/companion/commit/bbc69a0da601c387a04de0d5bd970dbe84bc10b6))
* **telegram:** bind and answer in a forum group's General topic ([96af63b](https://github.com/croll83/companion/commit/96af63b85cbddc721a9356e3c74dd9306cd3261e))

## [1.9.0](https://github.com/croll83/companion/compare/the-companion-v1.8.0...the-companion-v1.9.0) (2026-11-11)


### Features

* **models:** offer Fable 5.2 instead of Fable 5.1 ([26a734e](https://github.com/croll83/companion/commit/26a734e35a2408f2b4aa8bbcda021463b09423bc))
* **models:** offer Fable 5.2 instead of Fable 5.1 ([e50720f](https://github.com/croll83/companion/commit/e50720f8f8a2a281237a9bf948dc9f538fb87cd9))

## [1.8.0](https://github.com/croll83/companion/compare/the-companion-v1.7.0...the-companion-v1.8.0) (2026-10-29)


### Features

* **domains:** private MCP servers with Companion-managed OAuth and API keys ([56ba360](https://github.com/croll83/companion/commit/56ba360dac9168b64a83ece0e7be2f5b89bf61f4))
* **domains:** private MCP servers with Companion-managed OAuth and API keys ([457dbb4](https://github.com/croll83/companion/commit/457dbb45ef8340433e6251d420a41c4a66fb8946))
* **llm-proxy:** answer Claude Code's WebSearch with a Tavily or Brave backend ([8b77234](https://github.com/croll83/companion/commit/8b77234e121bfddadc0f8d7bb18f4890ddec4b4d))
* **local-llm:** keep WebSearch on providers whose proxy answers it ([4a23ee6](https://github.com/croll83/companion/commit/4a23ee6a81db8a1ab898716c8b621df8ff8c84f0))
* **local-llm:** Local choice, provider settings and badges in the UI ([a8a993b](https://github.com/croll83/companion/commit/a8a993b51a34769f1caeb4e5c1b906afb67a5b60))
* **local-llm:** run Claude Code sessions on a local model through a standalone proxy ([b633b32](https://github.com/croll83/companion/commit/b633b328bd7a97e733f6fff4272b47a21a0f6d5e))
* **local-llm:** run Claude Code sessions on a local provider ([eaae59d](https://github.com/croll83/companion/commit/eaae59d01f8560052e2b6ecb73065a7f1713510b))
* **local-llm:** standalone Companion LLM proxy for vLLM ([3a3f369](https://github.com/croll83/companion/commit/3a3f36982d89810b5d8c6f4778b4ace849010e29))
* **sidebar:** unread results, busy dots, domain badges and result toasts ([b371a77](https://github.com/croll83/companion/commit/b371a77a6f11e6ee7f6b7c273c738dd947ca283f))
* **sidebar:** unread results, busy dots, domain badges and result toasts ([926ed50](https://github.com/croll83/companion/commit/926ed508301238a535012e5534fb17fea02729d0))


### Bug Fixes

* **llm-proxy:** fold mid-conversation system messages into user turns ([ba33429](https://github.com/croll83/companion/commit/ba33429e14e3dd26dfbc9e4ca50d0a2289380a33))
* **questions:** multiSelect questions use checkboxes and send every choice ([80c5240](https://github.com/croll83/companion/commit/80c5240f9a0cb70f0e2d58ea24e4410d5497dcf3))
* **sessions:** let Claude ask questions and request approvals, Codex ask blocking questions ([ceeaed1](https://github.com/croll83/companion/commit/ceeaed10b48d3f0c9a783d70539525757c3db5de))
* **sessions:** let Claude ask questions and request approvals, Codex ask blocking questions ([e1610cd](https://github.com/croll83/companion/commit/e1610cd1550ada785ef8cac0aa64b94d8d5112ad))
* **sessions:** no stuck reconnecting spinner after idle-kill, no busy dot while a CLI boots ([eefb632](https://github.com/croll83/companion/commit/eefb632cf2fc9a031fc15edb9fdb0bb346e46774))

## [1.7.0](https://github.com/croll83/companion/compare/the-companion-v1.6.0...the-companion-v1.7.0) (2026-10-16)


### Features

* **brains:** embedded brains run the brains core; notes waiting for a person can be included ([f57df3d](https://github.com/croll83/companion/commit/f57df3da86b650362fbdd541f88e2bf0cdb2a4eb))
* **brains:** embedded brains run the brains core; notes waiting for a person can be included ([95fe7c1](https://github.com/croll83/companion/commit/95fe7c1c155c790d2904c27986478a4583c5c7ae))
* **domains:** Linear tab, board tab and display-name rename in the domain page ([d8c95ce](https://github.com/croll83/companion/commit/d8c95cece876e4059010d08068b5ce3adda32485))
* **domains:** link a domain to a Linear team/project, board API and per-domain rules ([642a2fb](https://github.com/croll83/companion/commit/642a2fb8ea1145b6835d6ecdfe4bea38acf49e52))
* **domains:** per-domain Linear boards, domain link and per-domain rules ([cd6b4e0](https://github.com/croll83/companion/commit/cd6b4e0d659e124e3b08f564c3c8e7d40861dbc1))
* **home:** scope the Linear picker to the session domain's team/project ([7ebdac3](https://github.com/croll83/companion/commit/7ebdac32a67f275f2887753215b10ca682e3a2b2))
* **linear:** present connection rules as defaults for domains, label the switches ([072bca3](https://github.com/croll83/companion/commit/072bca39e6e44af54d99e56c9ca04d42da23820a))


### Bug Fixes

* **domains:** show what the connection default does in the Linear rules ([fa85d51](https://github.com/croll83/companion/commit/fa85d518c2bb033d4879bb407969c1f40dc5cde3))
* **linear:** keep the project issues query shape, return branch and team id ([a603961](https://github.com/croll83/companion/commit/a603961ddab56e0a144d40d450a44f08732aaa01))

## [1.6.0](https://github.com/croll83/companion/compare/the-companion-v1.5.0...the-companion-v1.6.0) (2026-10-15)


### Features

* **agents:** choose the reasoning effort of an agent's runs ([c306541](https://github.com/croll83/companion/commit/c3065410dceb94fba465bf8cb6a0cbd94c0bf48d))
* **agents:** reasoning effort for agents and brain consolidation ([0131ae8](https://github.com/croll83/companion/commit/0131ae87fafce9f646c9df29e592a0972c5fc69d))
* **brains:** consolidation runs at high reasoning effort by default ([e3d9d7b](https://github.com/croll83/companion/commit/e3d9d7b71742b18bcdc757f082f068198c33189e))


### Bug Fixes

* **codex:** keep the reasoning effort on relaunch and report it in session_init ([88a6361](https://github.com/croll83/companion/commit/88a6361fa320c1abb65ca4c32aded180c8a2297b))

## [1.5.0](https://github.com/croll83/companion/compare/the-companion-v1.4.1...the-companion-v1.5.0) (2026-10-14)


### Features

* guided memory migration for legacy sessions ([7ceb55b](https://github.com/croll83/companion/commit/7ceb55ba60ec08fc0407b404dc2be90431d0f02b))
* **server:** list and copy a legacy session's folder memory ([b1588ec](https://github.com/croll83/companion/commit/b1588ec3ff5440624c4a8d3479dc36c333d49c6b))
* **ui:** guided memory migration for legacy sessions ([6cae57a](https://github.com/croll83/companion/commit/6cae57a208df98cae0b94b5ebbf39f33620963de))

## [1.4.1](https://github.com/croll83/companion/compare/the-companion-v1.4.0...the-companion-v1.4.1) (2026-10-14)


### Bug Fixes

* **release:** upload the tarball of the released version, never a stray one ([6f717ae](https://github.com/croll83/companion/commit/6f717ae933ecc2bf98faff101f57df513f37fb4a))

## [1.4.0](https://github.com/croll83/companion/compare/the-companion-v1.3.0...the-companion-v1.4.0) (2026-10-14)


### Features

* **agents:** archive a successful run's session after a grace period ([82c9a76](https://github.com/croll83/companion/commit/82c9a76e97fc454b63498f71b430edb85740d06b))
* **agents:** run agents in a domain ([3fad654](https://github.com/croll83/companion/commit/3fad6542346569a593f65dba2480af7bedcb17d4))
* **agents:** run hooks around the runs of brain consolidation agents ([ca0cdc5](https://github.com/croll83/companion/commit/ca0cdc56bb6558f5b0271ced7fefa8dbd4cbdecc))
* **brains:** brains API with health, connection test and plugin adoption ([d9b785d](https://github.com/croll83/companion/commit/d9b785d07fd02369fd9f05640c7ab27be757cf82))
* **brains:** Brains page to connect and manage remote brains ([40297f6](https://github.com/croll83/companion/commit/40297f6e9ef9a2f741d1d9e0fa1227720ed1b221))
* **brains:** connect a domain's brain to Claude Code and Codex sessions ([6eedf24](https://github.com/croll83/companion/commit/6eedf24a6e96f1f026e23ff76697c70de4e3d38c))
* **brains:** connect remote brains and give each domain one brain ([f0e116b](https://github.com/croll83/companion/commit/f0e116bb4e0c914602092546df7a2d16259673dc))
* **brains:** consolidation of embedded brains with verified post-sync ([7c6d9fd](https://github.com/croll83/companion/commit/7c6d9fdc81c96279d238e6ff0d2578c51af9e908))
* **brains:** Consolidation tab, and the last consolidation on the card ([209f7c9](https://github.com/croll83/companion/commit/209f7c9417f93445c11ea98fa72ebae378dcea82))
* **brains:** embedded brains in the Brains page ([047cd80](https://github.com/croll83/companion/commit/047cd80f873262d7ba175c1aad3cea628c749c65))
* **brains:** generic brain server core and its Bun bundle ([04b1c9f](https://github.com/croll83/companion/commit/04b1c9f3ca875d08461074406d2d3410b8873b4a))
* **brains:** new brain wizard, adoption check, Pages and Inbox tabs ([c95cf8a](https://github.com/croll83/companion/commit/c95cf8a6a55ff5f524da7b08bb41c2600b335bb3))
* **brains:** new wiki from a template, guided lint, content routes ([26266ef](https://github.com/croll83/companion/commit/26266ef6ba57fdca871d99615e32f373e3c2c628))
* **brains:** OAuth and server skill in the Brains page ([c4c33b0](https://github.com/croll83/companion/commit/c4c33b01db1432da6f34c5f73e7592d5f61af4aa))
* **brains:** OAuth remote brains and the skill published by the brain server ([3e539d1](https://github.com/croll83/companion/commit/3e539d1f07919340e33401d3a716bb5830db8ef1))
* **brains:** OAuth remote brains and the skill published by the brain server ([51d7523](https://github.com/croll83/companion/commit/51d752385017266803a79ebf9de8bd45752b80b2))
* **brains:** page, source and inbox API in the brain core ([d2e675b](https://github.com/croll83/companion/commit/d2e675b0b2de4c92353f5c157a2145275a8af70c))
* **brains:** run embedded brains in Companion ([c6f169f](https://github.com/croll83/companion/commit/c6f169fbcd8a1b89a9a7f17d5ad95c0e7bfe5ecc))
* **brains:** store remote brains and give each domain one brain ([fa14f45](https://github.com/croll83/companion/commit/fa14f45d8ffd9032e18ba1b9ff1990051481efed))
* domains — shared memory, skills, MCP and instructions per session group (Claude + Codex) ([ab1b2bf](https://github.com/croll83/companion/commit/ab1b2bfb106128a8353b01e232db590ce2ad9fea))
* **domains:** choose the domain's brain on its page ([afb17d6](https://github.com/croll83/companion/commit/afb17d669fd5e2c2fa10997c0ca31f996efe6fce))
* **domains:** domain registry and per-spawn context for Claude and Codex ([31779a0](https://github.com/croll83/companion/commit/31779a01ec4194d8a6573ed12fce84a7341bc5fc))
* **domains:** list and turn off per domain the MCP servers Claude loads by itself ([fe53bf4](https://github.com/croll83/companion/commit/fe53bf4bd71d8bc7984ee4dd3fea725b321eceea))
* **domains:** migrate a legacy session into a domain ([d572108](https://github.com/croll83/companion/commit/d5721081ce5208646cd98e08247ebcb4fa88324e))
* **domains:** new Domains page — domain list, per-domain views for MCP, skills, plugins ([d1132b7](https://github.com/croll83/companion/commit/d1132b707587acf712b88455320c70c9c60e1df5))
* **domains:** partial on/off maps, MCP follows domain &gt; GLOBAL &gt; on, single-skill choices ([31e3024](https://github.com/croll83/companion/commit/31e302405c7ae5d72a2ac1207a367bdf166e138d))
* **domains:** per-domain Claude in Chrome browser, including remote ([4f59dc1](https://github.com/croll83/companion/commit/4f59dc1b8e90e1c44a2cb60b37f2a76ebbd4ce5b))
* **domains:** plugins per domain, MCP server management, OAuth sign-in for MCP ([1846552](https://github.com/croll83/companion/commit/184655237f424d721f9245b6fdb34388cc6954b9))
* **domains:** sessions by domain, Domains API, change folder/domain, Chrome browser ([d42cb2d](https://github.com/croll83/companion/commit/d42cb2dd984cb1535964118e667751464b2f30d7))
* **domains:** turn marketplace plugins on per domain, add/remove MCP servers ([517b89e](https://github.com/croll83/companion/commit/517b89ebe6555a1dcf2d2b0492d18b8d53084fe3))
* **home:** always start session creation on "New folder in this domain" ([a545d0d](https://github.com/croll83/companion/commit/a545d0dfd885056cfcf50167c09d26cd7b2a3abe))
* **mcp:** sign in to OAuth MCP servers from the session panel; OAuth and env headers for Codex ([af81283](https://github.com/croll83/companion/commit/af812834d063992a1cbc237d575fac63740d1925))
* **models:** add Haiku 5.5; drop Opus 5, Sonnet 5 and Haiku 4.5 from the picker ([4b62272](https://github.com/croll83/companion/commit/4b62272beb3f06f47982c22750e7c9e9dfe214a9))
* **models:** add Haiku 5.5; drop Opus 5, Sonnet 5 and Haiku 4.5 from the picker ([53dc5d3](https://github.com/croll83/companion/commit/53dc5d3cd4a4afa766f612f81f55b7ac730e1034))
* **sessions:** amber title for legacy sessions, Copy ID button ([2e08775](https://github.com/croll83/companion/commit/2e08775583a22802d57878b733bc73be1ef78ab3))
* **sessions:** change a session's folder; group the sidebar by its own folder ([6df1f7f](https://github.com/croll83/companion/commit/6df1f7fb897546d0dc32ce6cd658e002c4708f00))
* **sessions:** Reload button under wake-ups to force-relaunch the focused session ([928d557](https://github.com/croll83/companion/commit/928d5575cd4f60bad1e2abfe54a8a289864b4c7a))
* **sessions:** Reload button under wake-ups to force-relaunch the focused session ([8c503c7](https://github.com/croll83/companion/commit/8c503c7f74fd6961acd73693e122749dcb25c537))
* **sidebar:** group sessions by domain only, no folder level ([4b8996b](https://github.com/croll83/companion/commit/4b8996bbfa689694bc4903c08a25e8ea465814d2))
* **sidebar:** group sessions by domain, then by their own folder ([249edc2](https://github.com/croll83/companion/commit/249edc215caf74b79ffdb7b3477facc2159a4c32))
* **ui:** Domains page ([df7b879](https://github.com/croll83/companion/commit/df7b8792a930b13a75a50a3e4cbc46c5c572a43b))
* **ui:** manual-only skill badge, preferred Chrome browser, agent domain ([449b2a0](https://github.com/croll83/companion/commit/449b2a05624cc88c5bd7e892ebde1059645d488f))
* **ui:** session domain, legacy badge and change folder/domain in the panel ([d7f57c4](https://github.com/croll83/companion/commit/d7f57c4eae8882a84b48ff4a3dd3bdc0da213650))
* **ui:** start a session in a domain, in a new or existing folder ([ee7c6af](https://github.com/croll83/companion/commit/ee7c6af60e0a6746940af4db03d1a6f91c5810dc))


### Bug Fixes

* **brains:** a second consolidation the same day gets its own run; remote consolidation under Advanced ([27defb5](https://github.com/croll83/companion/commit/27defb5c8a404801af68232477f12f7b574ce7ca))
* **brains:** clear a recovered brain's crash explanation ([fbb6c2a](https://github.com/croll83/companion/commit/fbb6c2ab41e7b3a7e03d5a932224d56882d3a96f))
* **brains:** keep brain tokens out of the shell commands Codex runs ([d5bfe77](https://github.com/croll83/companion/commit/d5bfe77562721aece9af896298808021702dcd1f))
* **brains:** lint the wiki after the sync, and log entries in the SCHEMA.md shape ([725515c](https://github.com/croll83/companion/commit/725515cdd2b9716508ed62e46b67a342d79d6eb1))
* **brains:** reload the wiki before the wiki check and the page list ([8618777](https://github.com/croll83/companion/commit/861877784265a029ef217aac409537d05d6e51b8))
* **codex:** a Codex session without a model gets the catalogue's default ([7d0fb93](https://github.com/croll83/companion/commit/7d0fb931d034a594e950601504d8837049271806))
* **codex:** an unreadable model catalogue never stops a launch ([50a48d8](https://github.com/croll83/companion/commit/50a48d8c6e9b6fc3b955bff2e87235e0a5994e47))
* **codex:** every init-error listener is called, so a failed agent run ends ([a0fc619](https://github.com/croll83/companion/commit/a0fc619ffb064390d1f5f3db34353b1382055705))
* **codex:** keep a single WebSocket in the Codex proxy ([98db3c8](https://github.com/croll83/companion/commit/98db3c8af82fb8a4d1585fbcab8ee87ca554ba97))
* **composer:** list each skill once in the / menu ([601e574](https://github.com/croll83/companion/commit/601e57478e10d3efb804f94259a958757c608fc7))
* **domains:** show every skill's switch right away in the Skills view ([40e74b0](https://github.com/croll83/companion/commit/40e74b0f419cbbfe07cfafb4303e4ef917516483))


### Code Refactoring

* **models:** share the Claude model catalog with the server ([9c24f58](https://github.com/croll83/companion/commit/9c24f58c91213d455bb25abfdb9ceeb952cf2d93))

## [1.3.0](https://github.com/croll83/companion/compare/the-companion-v1.2.0...the-companion-v1.3.0) (2026-10-05)


### Features

* **agents-ui:** pick Brief or Fork a session in the agent editor ([a2c1595](https://github.com/croll83/companion/commit/a2c159515bcd7f233926b30b2b8a1c977482389e))
* **agents-ui:** Runs in the sidebar, honest permissions, run and schedule state ([d85a96c](https://github.com/croll83/companion/commit/d85a96c873bce1508de00ca07999c4faced43dbc))
* **agents:** "fork" context mode — runs start from a copy of a session ([084a666](https://github.com/croll83/companion/commit/084a666fb96dcbb9be927b9e6cbacfed86dd6891))
* **agents:** finish runs on their result, guard the webhook, validate schedules ([ce50ee5](https://github.com/croll83/companion/commit/ce50ee5bab168495194e3d6da3d527a3cf872a69))
* **config-panel:** editable settings, New… actions and Codex files in the Project/User panel ([7a85b47](https://github.com/croll83/companion/commit/7a85b4720c28d99ac3231a91d70940fe9899bd3f))
* **envs:** folder-scoped env profiles resolved at every spawn and relaunch ([852c441](https://github.com/croll83/companion/commit/852c4418edaddc3d9bbb6f74fb977ce0d5cc8375))
* **envs:** scope editor, grouped list and applied profiles in the UI ([f326065](https://github.com/croll83/companion/commit/f3260651022cfa5ad844c0d6f610b5a7e0a1e6aa))
* folder-scoped environments, agents overhaul, session wake-ups and a built-in Companion MCP ([186954d](https://github.com/croll83/companion/commit/186954d537da4830bb053ad898d883862bc5f799))
* **mcp-ui:** Settings switch, "Created by session" on agents, Companion MCP guide ([2ba67b1](https://github.com/croll83/companion/commit/2ba67b100651070c51e2539e42d58f136e76e54d))
* **mcp:** built-in companion MCP server for wake-ups and agents ([17e8ae7](https://github.com/croll83/companion/commit/17e8ae701ab843ca166cdc57f9f71b47c9e15e51))
* **server:** discover Claude/Codex config like the CLIs and add session-scoped config file routes ([e596db1](https://github.com/croll83/companion/commit/e596db1473fb94e2c944f154df623ca23f1bbc8b))
* **sessions:** scheduled wake-ups and messages to stopped sessions ([92947ed](https://github.com/croll83/companion/commit/92947ede776d70a42a3c20098696d749eabff721))


### Bug Fixes

* **agents:** leave other instances' runs and live sessions' folders alone ([aaea8b3](https://github.com/croll83/companion/commit/aaea8b35ddab447d983c1a9b0f2d652b1303ab23))
* **codex:** give Companion sessions the user's global AGENTS.md ([ba6d8c6](https://github.com/croll83/companion/commit/ba6d8c68414f9fddc67031ecb480692a34c6161b))
* **codex:** give Companion sessions the user's global AGENTS.md ([d0b1387](https://github.com/croll83/companion/commit/d0b1387fc6b0c962428951e49b3d9906b9690acb))
* **codex:** keep workspace-write sessions in their sandbox on every turn ([13807ac](https://github.com/croll83/companion/commit/13807ac5689c2927b8dafe7f6e669b5a896c2d61))
* **config-panel:** guard failed loads, label config.toml scope, hide empty New menus ([a4f262f](https://github.com/croll83/companion/commit/a4f262fe0b154e8d86d12d26b2a504d6783e0a0f))
* **config-panel:** make the Project/User panel discover, create and edit config like the CLIs; fix the @ prompt menu ([af82559](https://github.com/croll83/companion/commit/af8255942aef42e2413bc5d587b1b73caf710967))
* **logger:** never delete the service's live stdout/stderr log files ([9a34fc9](https://github.com/croll83/companion/commit/9a34fc9316d22a5a76403072bf9429e21d0c751c))
* **logger:** never delete the service's live stdout/stderr log files ([f00265e](https://github.com/croll83/companion/commit/f00265ef4d87a3c3379fa5fb00eb702a1100dd55))
* **mcp:** MCP tokens read only their own session record ([800074f](https://github.com/croll83/companion/commit/800074f7e67630803540cdb88f16ffbf28476d96))
* **mcp:** scope session tokens and close the ways out of a restricted session ([108d3d7](https://github.com/croll83/companion/commit/108d3d7915b1876839988cfaf98e4d614fb7b200))
* **prompts:** editable composer while disconnected and an honest Enter hint ([4e1bc09](https://github.com/croll83/companion/commit/4e1bc09f720f6cd70666f98936706bed20958b73))
* **prompts:** let Enter send unless a saved prompt was explicitly picked ([a8c907f](https://github.com/croll83/companion/commit/a8c907fc74b7ef2d4d411e8aba097050159eda56))
* **server:** honour COMPANION_HOME for the auth token and Linear connections ([591dcf5](https://github.com/croll83/companion/commit/591dcf5dffd09f982e7fbc480739ccc3a81b9da8))
* **server:** keep config-file routes from following project symlinks outside the project ([d010f1e](https://github.com/croll83/companion/commit/d010f1e6ea0082fdc521411dc47902d1bf5c7f08))
* **server:** reject session requests that ask for a removed sandbox ([8e42f53](https://github.com/croll83/companion/commit/8e42f5394c6a31b70b9d9392a083e4e2afd7e9df))
* **server:** warn at startup about a Funnel left on by older versions ([c6ec997](https://github.com/croll83/companion/commit/c6ec997299ead6443dd164cad4d6134850d98a0f))
* **server:** write agents, settings and Linear connections owner-only ([c6bfe13](https://github.com/croll83/companion/commit/c6bfe137765962216602f73bb0d38d974304f430))


### Code Refactoring

* drop the container-only creation progress detail ([cc3ccbe](https://github.com/croll83/companion/commit/cc3ccbe9cce292abc1bfcfc27b387ea9e266bebd))
* **logger:** drop the redundant rotation dedupe and document the bound's scope ([a9ac20d](https://github.com/croll83/companion/commit/a9ac20d231312c7b6ac09ae161dd0e6368464185))
* remove container sessions and sandboxes ([d887f5f](https://github.com/croll83/companion/commit/d887f5f17cbd9de5d0484b423bf4323f398b330c))
* remove the Tailscale integration and container sandboxes ([f8c53cb](https://github.com/croll83/companion/commit/f8c53cb00bddc77e9e1e12d77b33d9c0ee430c6f))
* **server:** delete the unused session-creation-service ([3da909c](https://github.com/croll83/companion/commit/3da909ccba59021b2836dbc976d25bda1871b58b))
* **server:** remove the Tailscale Funnel manager and routes ([abbca25](https://github.com/croll83/companion/commit/abbca25a9d827272b3af35ba672fd0ef9c46327d))
* **ui:** remove the Tailscale integration page and card ([a2b32ec](https://github.com/croll83/companion/commit/a2b32ec583eb64da2b18fa8010caa2b59b1e5641))

## [1.2.0](https://github.com/croll83/companion/compare/the-companion-v1.1.0...the-companion-v1.2.0) (2026-10-04)


### Features

* **system:** warn when Companion runs on Bun older than 1.4.0 ([a36479a](https://github.com/croll83/companion/commit/a36479ade0bd62364e170fc0bfb2cadbbc8956f1))
* **system:** warn when Companion runs on Bun older than 1.4.0 ([7097cac](https://github.com/croll83/companion/commit/7097cac7147f603b51878ce35f1ab5e445bbc4c1))


### Bug Fixes

* **playground:** isolate Bun runtime alert sample dismissals from the app banner ([b6e0716](https://github.com/croll83/companion/commit/b6e0716753ec02dca3540c6c2ea754d677b513fd))
* **settings:** accept and persist cliBridgeMode "stdio" end to end ([776d881](https://github.com/croll83/companion/commit/776d881d1cb03a5c62876e0dd57832372b762634))
* **settings:** accept and persist cliBridgeMode "stdio" end to end ([164b61e](https://github.com/croll83/companion/commit/164b61e3eca49afe433e07f71b787d2ac5ee051c))
* **settings:** ignore stale bridge-mode saves and share the default mode ([a69abad](https://github.com/croll83/companion/commit/a69abad657500b9a7da08bba28c48886c0b0804a))

## [1.1.0](https://github.com/croll83/companion/compare/the-companion-v1.0.0...the-companion-v1.1.0) (2026-10-04)


### Features

* **chat:** show message times and day separators with a global time-zone setting ([687d265](https://github.com/croll83/companion/commit/687d265b48737268b9f9034f424b7e16dbfd1274))
* **chat:** show message times and day separators with a global time-zone setting ([c29e066](https://github.com/croll83/companion/commit/c29e0661dead541960fb9b6ec111741acbe1c85a))


### Bug Fixes

* **chat:** keep unstamped history in place and harden message times ([a4c1182](https://github.com/croll83/companion/commit/a4c11827e60f5a95f3142229ee7dc0e0be96f06e))
* **github-pr:** drain gh stdout while it runs and stop piping unread stderr ([e2bf912](https://github.com/croll83/companion/commit/e2bf91228128bab54b6f082cbfd06820cbf17e71))
* **github-pr:** drain gh stdout while it runs and stop piping unread stderr ([d971cc2](https://github.com/croll83/companion/commit/d971cc214e89e0321a03749b53a1d0b22384f216))

## [1.0.0](https://github.com/croll83/companion/compare/the-companion-v0.103.0...the-companion-v1.0.0) (2026-10-03)


### Features

* **attachments:** PDF upload in composer + files over Telegram bridge ([076cc09](https://github.com/croll83/companion/commit/076cc098b1025ac46222720f27fe6c48cc9ea225))
* **codex:** derive known protocol methods from the schema, end the manual allowlist ([a3b8458](https://github.com/croll83/companion/commit/a3b84581ba483a40db36ec21dd1f5d59d79043e4))
* **codex:** reasoning-effort selector + PDF attachments ([cfd1f36](https://github.com/croll83/companion/commit/cfd1f360260b88230204330e451bc28ebb7f6115))
* **codex:** steer the in-flight turn instead of queueing behind it ([fa306c0](https://github.com/croll83/companion/commit/fa306c03b287f87b40439a0269de9d31752e6563))
* **composer:** keep send next to stop while a turn is running ([9d20d0c](https://github.com/croll83/companion/commit/9d20d0c7ebf607a5220497a34c0d57b6bdb1e360))
* **effort:** change Claude effort in place, confirm by reading it back ([b16ef59](https://github.com/croll83/companion/commit/b16ef590d031d8b9d0f1ca8c5ecffe733d9f64b0))
* **models:** add Fable 5.1 (claude-fable-5-1) as the Fable option ([f050371](https://github.com/croll83/companion/commit/f050371ce86b3205acf3dfcb3a9072c9d1e32fab))
* **models:** add Opus 5.5, drop 4.8 and 4.7 from the picker ([02d0547](https://github.com/croll83/companion/commit/02d0547b967618acc453a363f352a2ac6306f9c0))
* **models:** add Sonnet 5.5 to the picker ([75282c2](https://github.com/croll83/companion/commit/75282c2bd24a10894a4759805fbe3a1e5087fa28))
* **refusal:** walk a fallback chain instead of one fixed model ([3986789](https://github.com/croll83/companion/commit/398678943ae2f9d6ee2e4261b704d80cea73693d))
* **telegram:** in-app Telegram bridge per session (group/topic binding) ([06cfe17](https://github.com/croll83/companion/commit/06cfe1784def8c8baf763c90b9b313a64fff78c1))
* **ui:** open local file links in a viewer instead of 404ing ([f4c8ff2](https://github.com/croll83/companion/commit/f4c8ff29e31e3adb032c3d397d58e5753957b9d5))
* **ultracode:** toggle Claude Code's ultracode from the composer ([bda546e](https://github.com/croll83/companion/commit/bda546ebe3106393eaa9a27c6d527e2951e589ff))


### Bug Fixes

* **claude-adapter:** only treat real intake frames as an input ack ([5cfa3d6](https://github.com/croll83/companion/commit/5cfa3d64d8aa1c226ed41291a4747db5c5b9b9fe))
* **cli-launcher:** stop discarding cliSessionId on a single quick --resume exit ([c8201f5](https://github.com/croll83/companion/commit/c8201f5242d4c496aa22d1025cc4747595e75479))
* **codex:** handle thread/settings/updated + remoteControl/status/changed ([b4565ca](https://github.com/croll83/companion/commit/b4565ca5276bc1ca1e0bd8bd1f414dbe607d168e))
* **codex:** make model and effort switchable mid-session ([6b9843e](https://github.com/croll83/companion/commit/6b9843eaf0892d06957e62d27db43aa1274ab129))
* **codex:** never lose a thread to a relaunch race with the old app-server ([5836631](https://github.com/croll83/companion/commit/5836631909b171553c95fa9b55adc2574bbf6503))
* **codex:** pick the model catalogue of the Codex version Companion runs ([6a56c61](https://github.com/croll83/companion/commit/6a56c61c2c0509e89dbdd90d47ecedec2945a393))
* **codex:** read the freshest model catalogue, supersede old generations ([142d6e5](https://github.com/croll83/companion/commit/142d6e51c359012bf14401d6d60a623e730e7516))
* **codex:** share one auth.json across sessions instead of copying it ([dee81e7](https://github.com/croll83/companion/commit/dee81e7f61a345b0d468f720e530e24c3e6408f5))
* **codex:** wait for the thread lock on a clock, not 3 tries ([6463e02](https://github.com/croll83/companion/commit/6463e02d786c4592c3d3283f279ddd51308f1e88))
* **sessions:** bring back a session whose transport died mid-turn ([3c18b4a](https://github.com/croll83/companion/commit/3c18b4a036f96d0e4eef5cd9f9bac3f5b0c1d90e))
* **sessions:** never idle-kill a CLI the CLI itself says has work in flight ([43aba62](https://github.com/croll83/companion/commit/43aba62b5a4a6a12f8fd57e7642789a312b3a92d))
* **sessions:** stop closing sessions that are alive, focused, or archived ([d94b5ac](https://github.com/croll83/companion/commit/d94b5ac43cdf3efac7b741561a5602177cbd5858))
* **telegram-bridge:** audit messages at queue time, not only at turn start ([86d3870](https://github.com/croll83/companion/commit/86d3870867690756c45123bb5af4fb39684381b1))
* **telegram-bridge:** cooldown to stop relaunch storm wiping cliSessionId ([f018bcb](https://github.com/croll83/companion/commit/f018bcbe9456dbde9791859fcc5c42679c0a943d))
* **telegram-bridge:** fail fast when a message is never picked up ([6e548cd](https://github.com/croll83/companion/commit/6e548cd711ebbae857773f69d922361e3e01b001))
* **telegram-bridge:** liveness = CPU delta + tool child, not 'has a socket' ([a7857b5](https://github.com/croll83/companion/commit/a7857b52ae163044475a8734178b9012dc091f7e))
* **telegram-bridge:** liveness via CPU RATE + recent socket traffic, not absolute CPU ([1d5ada8](https://github.com/croll83/companion/commit/1d5ada86bf93ee5d288f6102afca5f8132755583))
* **telegram-bridge:** long-turn timeout + relaunch on wedged/dead CLI ([3a50b13](https://github.com/croll83/companion/commit/3a50b136e51b729692fd15e41bb3c42abe49ff36))
* **telegram-bridge:** only relaunch a stalled turn when the CLI is provably idle ([cccaf1b](https://github.com/croll83/companion/commit/cccaf1b5155aabe9decdb9c42677bed4aff8fe7f))
* **telegram-bridge:** rolling mid-turn stall watchdog ([f37ce8c](https://github.com/croll83/companion/commit/f37ce8c3f5ef994dd049f3562e2f47ec94cdd33e))
* **telegram:** harden bridge — filename sanitization, queue cap, testable boot ([af39122](https://github.com/croll83/companion/commit/af39122ee4f02d47113350771a20e6fb4d269fb4))
* **telegram:** render the model's Markdown instead of printing it verbatim ([1beea56](https://github.com/croll83/companion/commit/1beea56eed2acdb6ed8202787386fa197743c200))
* **ui:** make backend errors visually distinct from system separators ([6b89358](https://github.com/croll83/companion/commit/6b89358fc279778d3255c0b241a75ae189caee96))
* **viewer:** render file-viewer markdown through the shared styled MarkdownContent ([f65dbf1](https://github.com/croll83/companion/commit/f65dbf1f389401513224b0c0f8d9f40cddcd06f9))
* **ws-bridge:** keep a live turn in 'streaming' — stop idle-kill SIGTERMing mid-turn CLIs ([dcf8ce8](https://github.com/croll83/companion/commit/dcf8ce889776cbf4483f47d685dcf2d784673ea3))


### Performance Improvements

* **history:** send the recent tail and page older messages on demand ([4295fcf](https://github.com/croll83/companion/commit/4295fcfcb84ad0ca0bd1cfcaf6f22374669cfc1d))
* **ws:** open sockets on demand instead of one per session ([7fe7dea](https://github.com/croll83/companion/commit/7fe7dea3644fe7cba35c1108b18b46ec2d5044ac))


### Code Refactoring

* **codex:** remove the handler module nothing ever called ([47f60fc](https://github.com/croll83/companion/commit/47f60fc3f8b7dba79d97a6338fd85e4ab9925f51))
* **telegram-bridge-child:** export boot() so tests drive startup portably ([c1f3d28](https://github.com/croll83/companion/commit/c1f3d2815ee26b62dd587fa185b983a7f9fde743))


### Miscellaneous Chores

* release 1.0.0 ([e944a85](https://github.com/croll83/companion/commit/e944a85d68674b72a4e454ed63fccb277ff03ed8))

## [0.103.0](https://github.com/croll83/companion/compare/the-companion-v0.102.0...the-companion-v0.103.0) (2026-08-14)


### Features

* **models:** add Claude Opus 5 (`claude-opus-5`) to the session model list, listed after Fable 5, with full low–max effort support

## [0.102.0](https://github.com/croll83/companion/compare/the-companion-v0.101.0...the-companion-v0.102.0) (2026-07-02)


### Features

* **models:** bump Sonnet 4.6 -&gt; Sonnet 5 in the session model list ([60ddd7d](https://github.com/croll83/companion/commit/60ddd7d3b67c61ba926682bc460e352061e7e519))
* robust connection lifecycle + Sonnet 5 model bump ([ff4d793](https://github.com/croll83/companion/commit/ff4d7931c2f6de5ed6ca52fbd9eb7608cc6d108a))
* **ws-bridge:** robust, activity-based connection lifecycle ([05015ca](https://github.com/croll83/companion/commit/05015ca80f275602cec6e6adc556998aa2855449))


### Bug Fixes

* **claude-adapter:** self-heal lost attach input on stdio re-attach ([baf4017](https://github.com/croll83/companion/commit/baf4017865ed0c9bd7a17a092f90b0ada53016df))

## [0.101.0](https://github.com/croll83/companion/compare/the-companion-v0.100.0...the-companion-v0.101.0) (2026-06-12)


### Features

* **docs:** serve documentation in-app at /docs ([9c6b98f](https://github.com/croll83/companion/commit/9c6b98f6ef7de33ec46b641989822797ab7953c7))


### Bug Fixes

* **ws-bridge:** show Reconnect when a stdio CLI session disconnects ([68618b0](https://github.com/croll83/companion/commit/68618b0a11370543b3918fbba467090b185746de))

## [0.100.0](https://github.com/croll83/companion/compare/the-companion-v0.99.1...the-companion-v0.100.0) (2026-06-12)


### Features

* **cli-check:** warn when the installed Claude CLI is too old for stdio mode ([35d7ff2](https://github.com/croll83/companion/commit/35d7ff22853b402c0d7687e65d63e9f9158375cb))
* **cli-launcher:** add stdio bridge mode for Claude (no --sdk-url) ([24f581b](https://github.com/croll83/companion/commit/24f581b3a7fddd0cab3bb0a120b84ceb0f2a0969))
* Fable 5 + reasoning effort, with stdio CLI bridge (no --sdk-url) ([520c0f3](https://github.com/croll83/companion/commit/520c0f3d2d979d2c06af22b66d47f13c0b60348c))
* Fable 5 + stdio CLI bridge + CLI-version banner ([#8](https://github.com/croll83/companion/issues/8)) ([520c0f3](https://github.com/croll83/companion/commit/520c0f3d2d979d2c06af22b66d47f13c0b60348c))
* **models:** add fable-5 + reasoning-effort control and refusal handling ([ffc561c](https://github.com/croll83/companion/commit/ffc561c9fd56956bfabe167f6b4a7310a1248abf))


### Bug Fixes

* **ask-user-question:** key answers by question text so the model sees them ([ea20f5b](https://github.com/croll83/companion/commit/ea20f5b95b15e6d3b980cb642c86da7e72a10575))

## [0.100.0](https://github.com/croll83/companion/compare/the-companion-v0.99.1...the-companion-v0.100.0) (2026-06-12)


### Features

* **cli-launcher:** add stdio bridge mode for Claude — spawn the CLI without `--sdk-url` and exchange NDJSON over stdin/stdout. Restores host Claude sessions on Claude Code 2.1.142+/2.1.175 (where `--sdk-url` is allowlist-restricted / repurposed for the Remote Control SSE transport) and unlocks Fable 5. ([24f581b](https://github.com/croll83/companion/commit/24f581b))
* **cli-check:** add a Claude CLI compatibility banner — feature-probes `claude --help` for the flags stdio mode needs (and a runtime backstop on spawn failure) and prompts `claude update` when the installed CLI is too old.
* **models:** add fable-5 + reasoning-effort control and refusal handling ([ffc561c](https://github.com/croll83/companion/commit/ffc561c))


### Bug Fixes

* **ask-user-question:** key answers by question text so the model sees them ([ea20f5b](https://github.com/croll83/companion/commit/ea20f5b))

## [0.99.1](https://github.com/croll83/companion/compare/the-companion-v0.99.0...the-companion-v0.99.1) (2026-05-29)


### Features

* **models:** add claude-opus-4-8 as default Claude model ([8c75073](https://github.com/croll83/companion/commit/8c75073ceac7be255de8402426d9428c518c341c))


### Miscellaneous Chores

* release the-companion 0.99.1 ([b213f7a](https://github.com/croll83/companion/commit/b213f7ae86318f4573df5bddb12ac0da1d311129))

## [0.99.0](https://github.com/croll83/companion/compare/the-companion-v0.98.0...the-companion-v0.99.0) (2026-05-15)


### Features

* **update-checker:** point auto-update to fork GitHub Releases instead of npm ([#4](https://github.com/croll83/companion/issues/4)) ([1614c6b](https://github.com/croll83/companion/commit/1614c6b69acad47e1e14af6de5258c67670f9906))

## [0.98.0](https://github.com/croll83/companion/compare/the-companion-v0.97.0...the-companion-v0.98.0) (2026-05-15)


### Features

* **cli-launcher:** add tlsLoopback bridge mode + hosts-check banner for Claude 2.1.142 allowlist ([#2](https://github.com/croll83/companion/issues/2)) ([6c1011a](https://github.com/croll83/companion/commit/6c1011a3ca0c04b28561346c7feafa74fca5e7ce))

## [0.97.0](https://github.com/croll83/companion/compare/the-companion-v0.96.0...the-companion-v0.97.0) (2026-05-15)


### Features

* add copy buttons for AI messages and code blocks ([d17f71e](https://github.com/croll83/companion/commit/d17f71e97bbc4eb728b79ac25a29b8f103a209b0))
* add Linux systemd support for service install/uninstall ([#169](https://github.com/croll83/companion/issues/169)) ([73fb3f7](https://github.com/croll83/companion/commit/73fb3f721efde79fec50f9c74a4f078f821c35d3))
* add MCP server management support ([#198](https://github.com/croll83/companion/issues/198)) ([018cf1f](https://github.com/croll83/companion/commit/018cf1f65ea5e281c19a39367f8cccf14ac56c1f))
* add release-please for automated npm publishing ([#24](https://github.com/croll83/companion/issues/24)) ([93b24ee](https://github.com/croll83/companion/commit/93b24ee4a12b3f32e81f59a348b25e89aaa86dce))
* **agents:** add conversational chat SDK, cloud relay, and runs view ([#471](https://github.com/croll83/companion/issues/471)) ([e8420c8](https://github.com/croll83/companion/commit/e8420c824cc07b8bb374ec15b6b01653e94daef6))
* **agents:** add Linear Agent Interaction SDK integration ([#486](https://github.com/croll83/companion/issues/486)) ([64b838d](https://github.com/croll83/companion/commit/64b838de84c4c5b21ee4b43d6853f36975a6923b))
* **agents:** add per-agent chat platform credentials ([#477](https://github.com/croll83/companion/issues/477)) ([afb9557](https://github.com/croll83/companion/commit/afb95575615516600a284666f6f55c5c121e9650))
* **agents:** add reusable agent system with triggers, MCP, and scheduling ([#397](https://github.com/croll83/companion/issues/397)) ([1849d5d](https://github.com/croll83/companion/commit/1849d5d7c2a2b3d4036f8b2aebd1adc84f14258e))
* **ai-validator:** add actionable error reasons for AI validation failures ([#457](https://github.com/croll83/companion/issues/457)) ([ab5455e](https://github.com/croll83/companion/commit/ab5455e33d7c148a62e8abb81c31306b4ed3d50f))
* allow dev server access over Tailscale/LAN ([#33](https://github.com/croll83/companion/issues/33)) ([9599d7a](https://github.com/croll83/companion/commit/9599d7ad4e2823d51c8fa262e1dcd96eeb056244))
* **assistant:** add Companion — persistent AI assistant session ([#268](https://github.com/croll83/companion/issues/268)) ([ec0e90b](https://github.com/croll83/companion/commit/ec0e90b8b58f0ec09104590b182941a4d7c9b503))
* **browser:** add browser preview for containerized sessions ([#505](https://github.com/croll83/companion/issues/505)) ([2e61e76](https://github.com/croll83/companion/commit/2e61e768ec3a99dea37212fe39bff3681ededdc9))
* **browser:** add browser preview tab with dual-mode support (container VNC + host proxy) ([#508](https://github.com/croll83/companion/issues/508)) ([4a30f96](https://github.com/croll83/companion/commit/4a30f9699d7ccfa749a1c0cf0477dbc2b433b21f))
* claude.md update ([7fa4e7a](https://github.com/croll83/companion/commit/7fa4e7adfdc7c409cfeed4e8a11f237ff0572234))
* **claude:** support channels protocol updates ([#613](https://github.com/croll83/companion/issues/613)) ([5baccb1](https://github.com/croll83/companion/commit/5baccb13ba0b87d2dfcaa9e0241951ca9febc684))
* **cli:** add service install/uninstall and separate dev/prod ports ([#155](https://github.com/croll83/companion/issues/155)) ([a4e5ba6](https://github.com/croll83/companion/commit/a4e5ba6ced2cc8041f61b303b0205f36e50b7594))
* **cli:** add stop and restart service commands ([#185](https://github.com/croll83/companion/issues/185)) ([04da8e5](https://github.com/croll83/companion/commit/04da8e5a3d3f0e363f662cdd6bca6145eaec479f))
* **cli:** start and stop Companion via daemon service ([#201](https://github.com/croll83/companion/issues/201)) ([39e2b79](https://github.com/croll83/companion/commit/39e2b79a6dbb70e7c7dcaf3ccbaf2116ac26b43a))
* **codex:** add offline protocol compatibility guardrails and playground coverage ([#194](https://github.com/croll83/companion/issues/194)) ([bf0a43e](https://github.com/croll83/companion/commit/bf0a43e5fdc791166e76391c0ee1ad3cf18dae10))
* **codex:** add plan mode with runtime Auto↔Plan toggle ([#325](https://github.com/croll83/companion/issues/325)) ([21ef723](https://github.com/croll83/companion/commit/21ef7237b9666ebd4cc5689c5db05a4b26f10bdd))
* **composer:** pre-populate slash commands and skills on session creation ([#500](https://github.com/croll83/companion/issues/500)) ([79b4664](https://github.com/croll83/companion/commit/79b466417631ab9f345e05d6d3d55d1786cdf398))
* **containers:** add Codex CLI support in Docker sessions ([#290](https://github.com/croll83/companion/issues/290)) ([992604b](https://github.com/croll83/companion/commit/992604b229542de87cacd8547c7d74955b05c5d8))
* **containers:** implement workspace isolation and git auth seeding in Docker sessions ([d651cc3](https://github.com/croll83/companion/commit/d651cc3144f65c939bdcb91f7f6900951a161552))
* **containers:** pull Docker images from ghcr.io + session creation progress UI ([#281](https://github.com/croll83/companion/issues/281)) ([e87cfae](https://github.com/croll83/companion/commit/e87cfaed99010c37e12eca5adcaa30e8e5c07cb6))
* **containers:** replace git worktree isolation with Docker container-based sessions ([#277](https://github.com/croll83/companion/issues/277)) ([92a6172](https://github.com/croll83/companion/commit/92a6172db4bfa4bef613f21fa1bc243c848f7b9d))
* **containers:** seed git auth (gitconfig + gh token) in Docker sessions ([198be0e](https://github.com/croll83/companion/commit/198be0ef7465e3d355e34945fa67151e0457f096))
* Corriger menu dossier mobile et décalage clavier ([#151](https://github.com/croll83/companion/issues/151)) ([8068925](https://github.com/croll83/companion/commit/8068925f6a5ec5c6b7a40b36398bd4f9be04708d))
* **cron:** add scheduled task system for autonomous sessions ([#84](https://github.com/croll83/companion/issues/84)) ([e02c55a](https://github.com/croll83/companion/commit/e02c55a079bb0f81b71bc7a1fd44b23181d97bb1))
* Development environment setup ([#472](https://github.com/croll83/companion/issues/472)) ([99fed7c](https://github.com/croll83/companion/commit/99fed7c1e35315e9bcec79ebd937010019796e20))
* **diff:** add diff base setting (last commit vs default branch) ([#308](https://github.com/croll83/companion/issues/308)) ([2a7f427](https://github.com/croll83/companion/commit/2a7f4271ef021db67c5b57d6509fe54853e930cc))
* **diff:** use git diff as source of truth; show A/M/D status icons and deleted files ([#385](https://github.com/croll83/companion/issues/385)) ([d1e0db5](https://github.com/croll83/companion/commit/d1e0db5f9b94bd5fe055455bf6b4f69714e350f5))
* **docker:** add Cubic CLI to the-companion image ([#499](https://github.com/croll83/companion/issues/499)) ([2b45aaa](https://github.com/croll83/companion/commit/2b45aaa2790e41cff2c940adb26106ddf06729ef))
* **docker:** add Docker-in-Docker and PostgreSQL to default image ([#596](https://github.com/croll83/companion/issues/596)) ([1bbfda0](https://github.com/croll83/companion/commit/1bbfda01943f798c877dd13759298efb6d32a0a5))
* **docker:** add standalone docker-compose CLI to default image ([#598](https://github.com/croll83/companion/issues/598)) ([d9611da](https://github.com/croll83/companion/commit/d9611dade088b9f5c2726e90eea2a8ae12175147))
* **docker:** background image pulls and streaming creation progress ([#311](https://github.com/croll83/companion/issues/311)) ([f3a7a5e](https://github.com/croll83/companion/commit/f3a7a5e48bbb371b828f8ffe53c8ad3448f1c07b))
* **editor:** move VS Code editor to dedicated tab with host fallback ([#358](https://github.com/croll83/companion/issues/358)) ([c169027](https://github.com/croll83/companion/commit/c169027ae77f28b9d491c4172b1e01e2af95c3a7))
* Fix Diffs panel for worktree/relative paths and untracked files ([#165](https://github.com/croll83/companion/issues/165)) ([6810643](https://github.com/croll83/companion/commit/681064328d2bf3f4fc5c3a1867abc1536d2d54f3))
* **folder-picker:** redesign with accessibility, keyboard nav, breadcrumbs, and search ([#568](https://github.com/croll83/companion/issues/568)) ([2d76819](https://github.com/croll83/companion/commit/2d768195b60fead3853e02dd3c160987975e42dc))
* Hide successful no-output command results ([#139](https://github.com/croll83/companion/issues/139)) ([a66e386](https://github.com/croll83/companion/commit/a66e386491e6887c5684cd70f63cc49cac0a64b7))
* **home:** pro ChatGPT/Cursor-style homepage redesign ([#570](https://github.com/croll83/companion/issues/570)) ([d698ebb](https://github.com/croll83/companion/commit/d698ebb4f80a73f11c2ee947ccb0206f2b9e23b8))
* **home:** redesign HomePage selectors into grouped sections ([#566](https://github.com/croll83/companion/issues/566)) ([6c5d255](https://github.com/croll83/companion/commit/6c5d255cfc860f2cb4c8c66357afec34ea3b2f3d))
* improve Enter key behavior on mobile devices ([bb9cc23](https://github.com/croll83/companion/commit/bb9cc23eef11674370bdc703bb97e8b08918faff))
* **integrations:** add linear setup, issue search, and startup context ([#326](https://github.com/croll83/companion/issues/326)) ([4612288](https://github.com/croll83/companion/commit/461228845965c45236c0e492f6bef50b71e80a24))
* **integrations:** add Tailscale Funnel integration for one-click HTTPS ([#482](https://github.com/croll83/companion/issues/482)) ([a79f1fd](https://github.com/croll83/companion/commit/a79f1fd4f45dad176a2f718029e4c6625cdd7f02))
* **integrations:** associate Linear ticket with session in TaskPanel ([#333](https://github.com/croll83/companion/issues/333)) ([943bf36](https://github.com/croll83/companion/commit/943bf36cd3f8fbdfc3f73fa48e7d9cd76fd12ea4))
* **integrations:** attach Linear project to git repo and show recent issues on homepage ([#331](https://github.com/croll83/companion/issues/331)) ([54239d7](https://github.com/croll83/companion/commit/54239d76f12cc7fea06f76ecd4957b8c06a50f05))
* **integrations:** auto-transition Linear issue to In Progress on session launch ([#332](https://github.com/croll83/companion/issues/332)) ([1df0c8c](https://github.com/croll83/companion/commit/1df0c8cb1d9c82f2756047af661611640de42836))
* **keepalive:** proactive CLI relaunch when frontend is disconnected ([#634](https://github.com/croll83/companion/issues/634)) ([6a0e7c5](https://github.com/croll83/companion/commit/6a0e7c599c1700ca750fee2b6ad93f8aed362e99))
* **landing:** add marketing landing page for thecompanion.sh ([#128](https://github.com/croll83/companion/issues/128)) ([170b89c](https://github.com/croll83/companion/commit/170b89c72012dfb0ba68239a7665634d65275aa3))
* **linear:** add guided Linear Agent setup wizard ([#522](https://github.com/croll83/companion/issues/522)) ([0bf218d](https://github.com/croll83/companion/commit/0bf218de9fd078c5fc190224b0f620392fe71759))
* **linear:** auto-create recommended branch when starting session with Linear issue ([#329](https://github.com/croll83/companion/issues/329)) ([51972b7](https://github.com/croll83/companion/commit/51972b78b32f6a7b2701016b55bf0675a4e13bc3))
* **linear:** inject Linear context into CLI system prompt ([#497](https://github.com/croll83/companion/issues/497)) ([db0ae68](https://github.com/croll83/companion/commit/db0ae6843da948273844acb2f7f9adafa05a42a3))
* **linear:** support multi-agent OAuth with per-wizard staging slots and UI redesign ([#586](https://github.com/croll83/companion/issues/586)) ([0b2d38a](https://github.com/croll83/companion/commit/0b2d38a8b874f666c5f97632c26f4db49884a3ca))
* **linear:** support multiple Linear connections with API key injection ([#496](https://github.com/croll83/companion/issues/496)) ([3c76a4b](https://github.com/croll83/companion/commit/3c76a4b8331f1519be1abb34476e53186dd57b48))
* Menu esthétique ergonomie ([#474](https://github.com/croll83/companion/issues/474)) ([033a854](https://github.com/croll83/companion/commit/033a8547d18bee4fd12b71fadb9322a1f445ef9c))
* **multi-agent:** enable codex by default and improve subagent UI ([#444](https://github.com/croll83/companion/issues/444)) ([973ca5f](https://github.com/croll83/companion/commit/973ca5facc9f9c1b36b3b48f0d7183c8fa54da47))
* **onboarding:** add provider setup wizard for Claude Code and Codex ([#615](https://github.com/croll83/companion/issues/615)) ([c2f2b55](https://github.com/croll83/companion/commit/c2f2b55118cb576532746cbde87eab4de4b87001))
* OpenRouter-based session auto-naming + settings page ([#168](https://github.com/croll83/companion/issues/168)) ([a86b1e7](https://github.com/croll83/companion/commit/a86b1e711ff1c38985bb3d622c6ec372a266637e))
* **platform:** add Companion Cloud managed platform foundation ([#401](https://github.com/croll83/companion/issues/401)) ([cdd6a0c](https://github.com/croll83/companion/commit/cdd6a0c1df616ffd16439339b0be745c812ad16a))
* **platform:** add hetzner provider and instance scaling ([#525](https://github.com/croll83/companion/issues/525)) ([4618efa](https://github.com/croll83/companion/commit/4618efad9fe4cf4dae634773784fe76460aa639a))
* **platform:** non-blocking instance creation with SSE streaming ([#518](https://github.com/croll83/companion/issues/518)) ([5972d60](https://github.com/croll83/companion/commit/5972d60954e1f34b010811e2d47caafa02557d84))
* **platform:** Railway deploy config, Resend emails, postgres.js driver ([#594](https://github.com/croll83/companion/issues/594)) ([eb64cb0](https://github.com/croll83/companion/commit/eb64cb0510a205c86964830592b4a5fcc9b99016))
* **plugins:** add event-driven plugin runtime with frontend integration ([#251](https://github.com/croll83/companion/issues/251)) ([fdc7418](https://github.com/croll83/companion/commit/fdc7418b7e0a0e17e31e0dbeaf45a7c0fad810cc))
* **prompts:** add global prompt library with @ insertion ([#319](https://github.com/croll83/companion/issues/319)) ([10b97b4](https://github.com/croll83/companion/commit/10b97b450c26e57ee0a2a5c96f42bc2c27cbb0c7))
* **recording-hub:** add hidden recording hub for replay, compat testing, and diagnostics ([#617](https://github.com/croll83/companion/issues/617)) ([6f6d411](https://github.com/croll83/companion/commit/6f6d411cc4e7cb7d16216f179212ef7ea44e4a40))
* **routing:** add session ID to URL hash for deep-linking ([#289](https://github.com/croll83/companion/issues/289)) ([ddd15ac](https://github.com/croll83/companion/commit/ddd15ac194390eb7b7bf4d7ff0850d71b2ff498a))
* **sandbox:** add init script testing and remove Dockerfile support ([#520](https://github.com/croll83/companion/issues/520)) ([39dc238](https://github.com/croll83/companion/commit/39dc238da6a4922e39bce5f1c71064f37c1c5a08))
* **sandbox:** enable sandbox system for Codex backend ([#521](https://github.com/croll83/companion/issues/521)) ([ea856b1](https://github.com/croll83/companion/commit/ea856b1668e4132e2aacbcf30e3ef43b61011f61))
* **sandbox:** separate sandbox from environment management ([#516](https://github.com/croll83/companion/issues/516)) ([d38dcc3](https://github.com/croll83/companion/commit/d38dcc34623048fdf881584691f9dabfad025d0d))
* **server:** add always-on session recorder with line-based rotation ([#262](https://github.com/croll83/companion/issues/262)) ([369df07](https://github.com/croll83/companion/commit/369df07642f74f7abb523ed0323912f4f6b3d989))
* **server:** add log file persistence with automatic rotation ([#554](https://github.com/croll83/companion/issues/554)) ([52d1cc0](https://github.com/croll83/companion/commit/52d1cc036561e6a9b4c9044f6391293c2c43b0c4))
* **server:** add runtime observability and reliability metrics ([#550](https://github.com/croll83/companion/issues/550)) ([4fdadd3](https://github.com/croll83/companion/commit/4fdadd3013503a882482c0c16e7f82008201cf0b))
* **server:** allow configuring session storage directory via COMPANION_SESSION_DIR ([#266](https://github.com/croll83/companion/issues/266)) ([3a63bc9](https://github.com/croll83/companion/commit/3a63bc915a16844aa2fbf33f08b60587efb9ea4a))
* **server:** formalize session state machine and transitions ([#541](https://github.com/croll83/companion/issues/541)) ([0cc85c1](https://github.com/croll83/companion/commit/0cc85c1703220d949ce0ca6f8f56d876ed59387d))
* **server:** implement typed internal event bus ([#536](https://github.com/croll83/companion/issues/536)) ([d8fa90b](https://github.com/croll83/companion/commit/d8fa90b7a38892267f1676187dece78ee272d308))
* **session-ui:** redesign tabs, terminal persistence and composer ([#306](https://github.com/croll83/companion/issues/306)) ([4a7fe9f](https://github.com/croll83/companion/commit/4a7fe9f4bdeef0dd41bb24d16dd530ed8c6e1939))
* **session:** add VS Code editor pane beside shell ([#354](https://github.com/croll83/companion/issues/354)) ([ab10a8d](https://github.com/croll83/companion/commit/ab10a8d09f200ba38a3ee3138505a868b94ace25))
* **settings:** add application update controls to settings ([#234](https://github.com/croll83/companion/issues/234)) ([17760af](https://github.com/croll83/companion/commit/17760afb3cade5e325b7771cabbe0f78034512e5))
* **settings:** add provider token configuration for Claude Code and Codex ([#623](https://github.com/croll83/companion/issues/623)) ([a555985](https://github.com/croll83/companion/commit/a5559854b55b9605a0203a1ac07a998696487ddf))
* **settings:** add public URL config + guided Linear webhook setup ([#478](https://github.com/croll83/companion/issues/478)) ([18f08d3](https://github.com/croll83/companion/commit/18f08d35ea412c5a81f0918197ea23a90f485a97))
* **sidebar:** add external links to docs, GitHub, and website ([#468](https://github.com/croll83/companion/issues/468)) ([6fe561e](https://github.com/croll83/companion/commit/6fe561e83fbdd90359bee7bf76587256b35d0704))
* **sidebar:** group sound and alerts under notification ([#203](https://github.com/croll83/companion/issues/203)) ([0077e75](https://github.com/croll83/companion/commit/0077e75208e7505a53db8a829a9480a77b8c3916))
* **sidebar:** redesign footer nav from grid to vertical list ([#470](https://github.com/croll83/companion/issues/470)) ([8fdd9f6](https://github.com/croll83/companion/commit/8fdd9f6b1b91e5cb311abfd46ee122358c2cd553))
* **sidebar:** redesign left sidebar navigation and sessions list ([#365](https://github.com/croll83/companion/issues/365)) ([000a748](https://github.com/croll83/companion/commit/000a7483c4fe7ad1df9dc8b1fa98ff0740c1c303))
* **sidebar:** redesign session items with status-first layout ([#368](https://github.com/croll83/companion/issues/368)) ([7287cfc](https://github.com/croll83/companion/commit/7287cfcb54cadbc35f1dff2ea7f0e42042b89124))
* **skills:** add new skills for design enhancement and adaptation ([a1643c4](https://github.com/croll83/companion/commit/a1643c4d4713168375c4dc4360be91d3903766ad))
* **task-panel:** redesign context panel with collapsible sections, design tokens, and accessibility ([#576](https://github.com/croll83/companion/issues/576)) ([a95145d](https://github.com/croll83/companion/commit/a95145d750fcb4272846373f4b93613cc1a84647))
* **telemetry:** add posthog analytics, opt-out controls, and CI env wiring ([#238](https://github.com/croll83/companion/issues/238)) ([743aeab](https://github.com/croll83/companion/commit/743aeab86aa5b9141c86f605bbd3572694c80113))
* **terminal:** add quick session terminal tabs for host and docker ([#299](https://github.com/croll83/companion/issues/299)) ([e4dfc51](https://github.com/croll83/companion/commit/e4dfc5141c54a898b0a5d4583ef3733b23a7d25d))
* The Vibe Companion complete web UI rewrite + npm package ([#23](https://github.com/croll83/companion/issues/23)) ([0bdc77a](https://github.com/croll83/companion/commit/0bdc77a81b21cd9d08ba29ea48844e73df3a1852))
* **ui:** add ActivityTray floating component for background agents and tasks ([#638](https://github.com/croll83/companion/issues/638)) ([abdfb4b](https://github.com/croll83/companion/commit/abdfb4bc7e096e810bde30b3cac844ceb2d8f469))
* **ui:** add compacting context indicator in message feed ([#462](https://github.com/croll83/companion/issues/462)) ([9bfab3c](https://github.com/croll83/companion/commit/9bfab3c8786d0273da0bb247c3f6bcd71028608c))
* **ui:** add full-screen session launch overlay ([#287](https://github.com/croll83/companion/issues/287)) ([0f31196](https://github.com/croll83/companion/commit/0f3119629de91271a0f3d92da2124f5028fe543b))
* **ui:** add reconnection indicator for CLI sessions ([#593](https://github.com/croll83/companion/issues/593)) ([cbaba1d](https://github.com/croll83/companion/commit/cbaba1de28cfdaaa32a6b2acc35e9de651c3daab))
* **ui:** enhanced tool rendering, tool_progress, and Codex session details ([#264](https://github.com/croll83/companion/issues/264)) ([a12963c](https://github.com/croll83/companion/commit/a12963cd014643fdd6785b03ad9e57016c1f7219))
* **ui:** make right sidebar modular with inline configuration ([#345](https://github.com/croll83/companion/issues/345)) ([a9a7905](https://github.com/croll83/companion/commit/a9a7905374e2dcf0c173b3fa9f04a7f209f75a6f))
* **ui:** show session name in top bar ([#228](https://github.com/croll83/companion/issues/228)) ([a9dc926](https://github.com/croll83/companion/commit/a9dc926d761c2dbbef741a2e7b05ecba29bd29b8))
* **update:** add Docker image update dialog after app update ([#526](https://github.com/croll83/companion/issues/526)) ([7b18479](https://github.com/croll83/companion/commit/7b184796a2b33113fa0fe159e1a96e6de36673f0))
* **web:** adaptive server-side PR polling with WebSocket push ([#178](https://github.com/croll83/companion/issues/178)) ([57939e4](https://github.com/croll83/companion/commit/57939e4030a4b0e5a7dae39d93c34944e3bdff0f))
* **web:** add @ mention prompt support to home page input ([#419](https://github.com/croll83/companion/issues/419)) ([94dbb4e](https://github.com/croll83/companion/commit/94dbb4e4d44317aa823125678b6210f5c6adee96))
* **web:** add auth, PWA, process panel, editor/files, page redesigns, and theme polish ([#396](https://github.com/croll83/companion/issues/396)) ([cb2f101](https://github.com/croll83/companion/commit/cb2f101d7c2764fbaa0d582ed1022763706c9283))
* **web:** add browser web notifications ([#191](https://github.com/croll83/companion/issues/191)) ([092c59a](https://github.com/croll83/companion/commit/092c59aff620aa2b2eac51903c01ad7cb0c4bc8e))
* **web:** add Claude Opus 4.7 to model list ([242e44b](https://github.com/croll83/companion/commit/242e44be627118f8d2897ebfd22662ffa6f9c278))
* **web:** add CLAUDE.md editor button in TopBar ([#170](https://github.com/croll83/companion/issues/170)) ([f553b9b](https://github.com/croll83/companion/commit/f553b9b86842f0b47c0bf24b08903e0352b7b078))
* **web:** add Clawd-inspired pixel art logo and favicon ([#70](https://github.com/croll83/companion/issues/70)) ([b3994ef](https://github.com/croll83/companion/commit/b3994eff2eac62c3cf8f40a8c31b720c910a7601))
* **web:** add component playground and ExitPlanMode display ([#36](https://github.com/croll83/companion/issues/36)) ([e958be7](https://github.com/croll83/companion/commit/e958be780f1b6e1a8f65daedbf968cdf6ef47798))
* **web:** add create Linear issue button in context section ([#421](https://github.com/croll83/companion/issues/421)) ([22e658c](https://github.com/croll83/companion/commit/22e658c1c0c533a058887d12ebefbbee68e10d3c))
* **web:** add Docker Builder page and refactor Environment UI ([#454](https://github.com/croll83/companion/issues/454)) ([c97dc9e](https://github.com/croll83/companion/commit/c97dc9e52a49528b5e7a64bbf518c33f630d2853))
* **web:** add embedded code editor with file tree, changed files tracking, and diff view ([#81](https://github.com/croll83/companion/issues/81)) ([3ed0957](https://github.com/croll83/companion/commit/3ed095790c73edeef911ab4c73d74f1998100c5c))
* **web:** add embedded terminal in sidebar ([#175](https://github.com/croll83/companion/issues/175)) ([e711c5d](https://github.com/croll83/companion/commit/e711c5d5ef40edfa9c265642383a4c526b9b3ece))
* **web:** add git worktree support for isolated multi-branch sessions ([#64](https://github.com/croll83/companion/issues/64)) ([fee39d6](https://github.com/croll83/companion/commit/fee39d62986cd99700ba78c84a1f586331955ff8))
* **web:** add GitHub PR status to TaskPanel sidebar ([#166](https://github.com/croll83/companion/issues/166)) ([6ace3b2](https://github.com/croll83/companion/commit/6ace3b2944ec9e9082a11a45fe0798f0f5f41e55))
* **web:** add missing message-flow components to Playground ([#156](https://github.com/croll83/companion/issues/156)) ([ef6c27d](https://github.com/croll83/companion/commit/ef6c27dfa950c11b09394c74c4452c0b02aed8fb))
* **web:** add notification sound on task completion ([#99](https://github.com/croll83/companion/issues/99)) ([337c735](https://github.com/croll83/companion/commit/337c735e8267f076ada4b9ef01632d37376ec2d0))
* **web:** add OpenAI Codex CLI backend integration ([#100](https://github.com/croll83/companion/issues/100)) ([54e3c1a](https://github.com/croll83/companion/commit/54e3c1a2b359719d7983fa9ee857507e1446f505))
* **web:** add per-session usage limits with OAuth refresh and Codex support ([24ebd32](https://github.com/croll83/companion/commit/24ebd32f5ec617290b6b93e8bc76972a3b80d6a9))
* **web:** add permission suggestions and pending permission indicators ([10422c1](https://github.com/croll83/companion/commit/10422c1464b6ad4bc45eb90e6cd9ebbc0ebeac92))
* **web:** add prerelease update channel and preview CI pipeline ([#451](https://github.com/croll83/companion/issues/451)) ([6799c6f](https://github.com/croll83/companion/commit/6799c6f46124ff2da61d7612f344fbd23da9ec69))
* **web:** add PWA support for mobile home screen install ([#116](https://github.com/croll83/companion/issues/116)) ([85e605f](https://github.com/croll83/companion/commit/85e605fd758ee952e0d5b1dbc6f7065b514844a7))
* **web:** add update-available banner with auto-update for service mode ([#158](https://github.com/croll83/companion/issues/158)) ([727bd7f](https://github.com/croll83/companion/commit/727bd7fbd16557fd63ce41632592c1485e69713c))
* **web:** add usage limits display in session panel ([#97](https://github.com/croll83/companion/issues/97)) ([d29f489](https://github.com/croll83/companion/commit/d29f489ed9951d36ff45ec240410ffd8ffdf05eb))
* **web:** archive sessions instead of deleting them ([#56](https://github.com/croll83/companion/issues/56)) ([489d608](https://github.com/croll83/companion/commit/489d6087fc99b9131386547edaf3bd303a114090))
* **web:** enlarge homepage logo as hero element ([#71](https://github.com/croll83/companion/issues/71)) ([18ead74](https://github.com/croll83/companion/commit/18ead7436d3ebbe9d766754ddb17aa504c63703f))
* **web:** git fetch on branch picker open ([#72](https://github.com/croll83/companion/issues/72)) ([f110405](https://github.com/croll83/companion/commit/f110405edbd0f00454edd65ed72197daf0293182))
* **web:** git info display, folder dropdown fix, dev workflow ([#43](https://github.com/croll83/companion/issues/43)) ([1fe2069](https://github.com/croll83/companion/commit/1fe2069a7db17b410e383f883c934ee1662c2171))
* **web:** git worktree support with branch picker and git pull ([#65](https://github.com/croll83/companion/issues/65)) ([4d0c9c8](https://github.com/croll83/companion/commit/4d0c9c83f4fe13be863313d6c945ce0b671a7f8a))
* **web:** group sidebar sessions by project directory ([#117](https://github.com/croll83/companion/issues/117)) ([deceb59](https://github.com/croll83/companion/commit/deceb599975f53141e9c0bd6c7675437f96978b8))
* **web:** implement AI validation mode for permission requests ([#420](https://github.com/croll83/companion/issues/420)) ([3436175](https://github.com/croll83/companion/commit/3436175dfb66810584ef168ad943f0e47086623d))
* **web:** improve streaming reliability and session branching controls ([#381](https://github.com/croll83/companion/issues/381)) ([200ab34](https://github.com/croll83/companion/commit/200ab34f42969e09c1a1e9bbb0ba6df44b791a6e))
* **web:** increase recorder max lines from 100k to 1M ([#426](https://github.com/croll83/companion/issues/426)) ([cf7a70b](https://github.com/croll83/companion/commit/cf7a70bf107722c48c784d8ca829196171ef27e3))
* **web:** make AI validation configurable per session ([#428](https://github.com/croll83/companion/issues/428)) ([bfec31a](https://github.com/croll83/companion/commit/bfec31a29e15441e1e3c251752d4570b6950692f))
* **web:** make saved prompts targetable by project scope or global ([#448](https://github.com/croll83/companion/issues/448)) ([805eb73](https://github.com/croll83/companion/commit/805eb73c7f3138a6feb5ad33a485dc60d9364a0a))
* **web:** move git fetch/checkout/pull inside Docker container ([#422](https://github.com/croll83/companion/issues/422)) ([02b22fa](https://github.com/croll83/companion/commit/02b22fa57dab59d95bf3a812c6800a1cdd121975))
* **web:** move git fetch/checkout/pull inside Docker container ([#424](https://github.com/croll83/companion/issues/424)) ([8559dcf](https://github.com/croll83/companion/commit/8559dcf49a23d1969b17907f33c4ffcf91205f63))
* **web:** named environment profiles (~/.companion/envs/) ([#50](https://github.com/croll83/companion/issues/50)) ([eaa1a49](https://github.com/croll83/companion/commit/eaa1a497f3be61f2f71f9467e93fa2b65be19095))
* **web:** persist sessions to disk for dev mode resilience ([#45](https://github.com/croll83/companion/issues/45)) ([c943d00](https://github.com/croll83/companion/commit/c943d0047b728854f059e26facde950e08cdfe0c))
* **web:** prompt to transition Linear issue status on session archive ([#441](https://github.com/croll83/companion/issues/441)) ([e8ed5bd](https://github.com/croll83/companion/commit/e8ed5bd4a3b30f20dcd7e10d64f834752bed8b37))
* **web:** redesign session list with avatars, auto-reconnect, and git info ([#111](https://github.com/croll83/companion/issues/111)) ([8a7284b](https://github.com/croll83/companion/commit/8a7284b3c08dc301a879924aea133945697b037a))
* **web:** replace CodeMirror editor with unified diff viewer ([#160](https://github.com/croll83/companion/issues/160)) ([f9b6869](https://github.com/croll83/companion/commit/f9b686902011ffd194a118cc1cb022bac71eaa3b))
* **web:** replace folder picker dropdown with fixed-size modal ([#76](https://github.com/croll83/companion/issues/76)) ([979e395](https://github.com/croll83/companion/commit/979e395b530cdb21e6a073ba60e33ea8ac497e2a))
* **web:** replace OpenRouter by Anthropic for AI features ([#439](https://github.com/croll83/companion/issues/439)) ([40d794c](https://github.com/croll83/companion/commit/40d794c24f90cd31628a362c960ad135877326e9))
* **web:** session rename persistence + auto-generated titles ([#79](https://github.com/croll83/companion/issues/79)) ([e1dc58c](https://github.com/croll83/companion/commit/e1dc58ce8ab9a619d36f2261cce89b90cfdb70d6))
* **web:** warn when branch is behind remote before session creation ([#127](https://github.com/croll83/companion/issues/127)) ([ef89d5c](https://github.com/croll83/companion/commit/ef89d5c208ca5da006aaa88b78dbd647186fb0df))


### Bug Fixes

* add Windows compatibility for binary resolution and process spawning ([#510](https://github.com/croll83/companion/issues/510)) ([79573af](https://github.com/croll83/companion/commit/79573af1243a74586f56b1cc5fd4558f76c2c69e))
* **agents:** add resilient webhook copy URL behavior ([#400](https://github.com/croll83/companion/issues/400)) ([07bbf9b](https://github.com/croll83/companion/commit/07bbf9b8e63ec9e20f0bb4ac52fd6d0d18614f71))
* **agents:** make webhook secret field editable for Linear/GitHub ([#485](https://github.com/croll83/companion/issues/485)) ([b3460db](https://github.com/croll83/companion/commit/b3460db75b5bec4ea116f41ea83e710c79566751))
* **agents:** replace emoji icons with SVG icon system ([#406](https://github.com/croll83/companion/issues/406)) ([d2ed31b](https://github.com/croll83/companion/commit/d2ed31b477e07d7f8d17e2a19c01599b45e05f69))
* always update statusLine settings on agent spawn ([#21](https://github.com/croll83/companion/issues/21)) ([71c343c](https://github.com/croll83/companion/commit/71c343cfd29fff3204ad0cc2986ff000d1be5adc))
* capture the return value and return early if the copy did not succeed. ([4762104](https://github.com/croll83/companion/commit/4762104f4ba3f8acbec57bd0125f98893a73b783))
* checkout selected branch when worktree mode is off ([#68](https://github.com/croll83/companion/issues/68)) ([500f3b1](https://github.com/croll83/companion/commit/500f3b112c5ccc646c7965344b5774efe1338377))
* **ci:** only tag Docker image as :latest on version tags ([63ca679](https://github.com/croll83/companion/commit/63ca67934ab6d4a9024f5aa6031b4e059baeca79))
* **ci:** rewrite coverage gate to enforce 80% on new/changed files ([#399](https://github.com/croll83/companion/issues/399)) ([e257897](https://github.com/croll83/companion/commit/e257897674024a5cad12f3468c73a7e2f9d7c799))
* **ci:** use bun run test instead of bun test in preview workflow ([#452](https://github.com/croll83/companion/issues/452)) ([f2e2f10](https://github.com/croll83/companion/commit/f2e2f10b7f74c9fb3126c9c9d2be1c74b43a3bf9))
* **ci:** use patch-core bump for preview npm versions (THE-216) ([#456](https://github.com/croll83/companion/issues/456)) ([c3c1115](https://github.com/croll83/companion/commit/c3c11156b33e2a5549293365d32107ccf93c8d51))
* **claude-adapter:** drop CLI user echo messages to prevent raw JSON in chat UI ([#592](https://github.com/croll83/companion/issues/592)) ([3368136](https://github.com/croll83/companion/commit/33681360e09c056f1e9f50d039209a5ce85ffc8b))
* **claude-adapter:** re-apply user echo drop fix reverted by [#589](https://github.com/croll83/companion/issues/589) ([#605](https://github.com/croll83/companion/issues/605)) ([ee65392](https://github.com/croll83/companion/commit/ee653928150ce7877d2baf79230dafbc5c9e3f84))
* **cli-launcher:** bypass shebang to use correct Node for Codex ([#223](https://github.com/croll83/companion/issues/223)) ([9fe1583](https://github.com/croll83/companion/commit/9fe158358880789ec80ea5bd5daf738a261089dc))
* **cli-launcher:** pass enriched PATH to spawned CLI/Codex processes ([#221](https://github.com/croll83/companion/issues/221)) ([661e8b4](https://github.com/croll83/companion/commit/661e8b45d9909b9e59b0ecb396a4fb7a143f2816))
* **cli-launcher:** use 127.0.0.1 in --sdk-url; add optional JSON-handoff bridge mode ([#655](https://github.com/croll83/companion/issues/655)) ([664f165](https://github.com/croll83/companion/commit/664f165042d8eb3d1ccc90bf11272258342dc685))
* **cli:** auto-update restarts service reliably via explicit systemctl/launchctl ([#208](https://github.com/croll83/companion/issues/208)) ([33fa67e](https://github.com/croll83/companion/commit/33fa67ebd75609b9a7b8700ce67b1dd949663b06))
* **cli:** expose stop/restart in help and add test ([#188](https://github.com/croll83/companion/issues/188)) ([c307525](https://github.com/croll83/companion/commit/c30752545f2137fd7c03525d5bb7f5f8851271d4))
* **cli:** fix Linux systemd service management (start, auto-restart) ([#213](https://github.com/croll83/companion/issues/213)) ([fc1dd65](https://github.com/croll83/companion/commit/fc1dd65a9fd32958d47499af1b35992a0c10fe8e))
* **cli:** refresh systemd unit file on start/restart to prevent restart loops ([#215](https://github.com/croll83/companion/issues/215)) ([35f80d9](https://github.com/croll83/companion/commit/35f80d963b1f0f0feccf7215a9bd4711b4520a12))
* **cli:** resolve binaries via user shell PATH when running as service ([#216](https://github.com/croll83/companion/issues/216)) ([47e4967](https://github.com/croll83/companion/commit/47e4967215a5bfd84c8afc2a86ce42151c73d187))
* **codex:** auto-relaunch session when transport drops with browsers connected ([#484](https://github.com/croll83/companion/issues/484)) ([c0ec63b](https://github.com/croll83/companion/commit/c0ec63be8e9e1814e33eef2fc9b58da1b09e06b7))
* **codex:** fall back to thread/start when thread/resume fails on session restart ([#524](https://github.com/croll83/companion/issues/524)) ([36e4179](https://github.com/croll83/companion/commit/36e41794e8aef968786021a03e688802710c5e51))
* **codex:** fix 3 critical bugs in Codex backend integration ([#147](https://github.com/croll83/companion/issues/147)) ([0ec92db](https://github.com/croll83/companion/commit/0ec92db909c7be42f94cc21d2890c9c123702dd7))
* **codex:** handle init failure gracefully and isolate per-session CODEX_HOME ([#210](https://github.com/croll83/companion/issues/210)) ([f4efcea](https://github.com/croll83/companion/commit/f4efceace6c260de92df728335678b7bded3e144))
* **codex:** handle unhandled Codex notification methods to prevent protocol drift warnings ([#637](https://github.com/croll83/companion/issues/637)) ([e0c242d](https://github.com/croll83/companion/commit/e0c242dd1b0c94ff5ddbf3f8e7e706ce6d5cd506))
* **codex:** handle WS reconnection and idle kill for Codex sessions ([#530](https://github.com/croll83/companion/issues/530)) ([f26a6b8](https://github.com/croll83/companion/commit/f26a6b809d4671ec1dd2716e312a007ec0da83cd))
* **codex:** harden connection resilience and error recovery ([#569](https://github.com/croll83/companion/issues/569)) ([b71281e](https://github.com/croll83/companion/commit/b71281e4ded9bc62be52c57b4bc8497a92fc10cc))
* **codex:** harden reconnect message delivery and ws port allocation ([#557](https://github.com/croll83/companion/issues/557)) ([de9d3f5](https://github.com/croll83/companion/commit/de9d3f5f4a3a17f02cd8eb3d6969d706de50933c))
* **codex:** improve reconnection reliability and prevent message loss ([#584](https://github.com/croll83/companion/issues/584)) ([273f86d](https://github.com/croll83/companion/commit/273f86da9e7c0267aa705c0b52e640dc4a02cf6a))
* **codex:** increase WS timeouts and auto-relaunch on RPC timeout ([#514](https://github.com/croll83/companion/issues/514)) ([2fcccf3](https://github.com/croll83/companion/commit/2fcccf39d72a59bc674b41e7d912297c3afce4eb))
* **codex:** normalize rate-limit reset timestamps ([#386](https://github.com/croll83/companion/issues/386)) ([f361696](https://github.com/croll83/companion/commit/f3616960e48dcddccc48c956621c819568157e49))
* **codex:** preserve parent id in task tool-use backfill ([#447](https://github.com/croll83/companion/issues/447)) ([a208ee4](https://github.com/croll83/companion/commit/a208ee42e09209866be39940c6fb2d480d9ecc5a))
* **codex:** prevent double disconnect callback and increase reconnect retries ([#567](https://github.com/croll83/companion/issues/567)) ([1dbc219](https://github.com/croll83/companion/commit/1dbc219a66f9ec85398c9efcaf5bc7b448bc4942))
* **codex:** resolve four stability issues breaking Codex sessions ([#562](https://github.com/croll83/companion/issues/562)) ([a978ab1](https://github.com/croll83/companion/commit/a978ab11269a01ef45d70204729aac526c212c6e))
* **codex:** resolve transport disconnect race causing stuck sessions on page refresh ([#595](https://github.com/croll83/companion/issues/595)) ([dd79e21](https://github.com/croll83/companion/commit/dd79e213d9cb6f04a920faa108a2af862728ecd1))
* **codex:** resolve WebSocket reconnect and message sync issues ([#564](https://github.com/croll83/companion/issues/564)) ([f1e0041](https://github.com/croll83/companion/commit/f1e0041fea0502c8679f320ab0d8adb186c8c35e))
* **codex:** use container cwd for docker runtime context ([#313](https://github.com/croll83/companion/issues/313)) ([ba6347b](https://github.com/croll83/companion/commit/ba6347ba90e93ba3e750b13b8687b7e428484725))
* **containers:** rewrite SSH git remotes to HTTPS inside containers ([6c867e3](https://github.com/croll83/companion/commit/6c867e36cc7b76a94c59e646ba37813b4aea651b))
* **containers:** switch Docker registry from ghcr.io to Docker Hub ([525687e](https://github.com/croll83/companion/commit/525687e3e6d4eae3ab1125599c62881ee0ce80ac))
* **copy-button:** always-visible on mobile + add message-level copy ([5ffec24](https://github.com/croll83/companion/commit/5ffec245a49098133e44e783b817bff9e0de4aaa))
* **CopyButton:** check execCommand return value before showing success ([4762104](https://github.com/croll83/companion/commit/4762104f4ba3f8acbec57bd0125f98893a73b783))
* **docker:** preserve containers on idle-kill and increase default timeout to 24h ([#602](https://github.com/croll83/companion/issues/602)) ([7f5eab2](https://github.com/croll83/companion/commit/7f5eab2924686b3cbfebf1abf94951a361a13d13))
* **docker:** propagate host git identity into containers ([#310](https://github.com/croll83/companion/issues/310)) ([81be828](https://github.com/croll83/companion/commit/81be828db84efb74772ef4cb89d4d83fc5b4e9f5))
* **docker:** remove legacy companion-dev image support ([#295](https://github.com/croll83/companion/issues/295)) ([fe8cc2a](https://github.com/croll83/companion/commit/fe8cc2a57390a5ccd5e2d18605995c043cfa26b4))
* **docs:** update mintlify docs.json schema ([265c89e](https://github.com/croll83/companion/commit/265c89eb3480974458dc7e0ad135a1fbb5b306b3))
* **editor:** replace vscode tab with codemirror behind settings ([#372](https://github.com/croll83/companion/issues/372)) ([52bc626](https://github.com/croll83/companion/commit/52bc626fdb1a27a06c2e13a2ef6aa59a4f0da9f9))
* **home:** eliminate layout shifts on homepage input ([#577](https://github.com/croll83/companion/issues/577)) ([0a5832a](https://github.com/croll83/companion/commit/0a5832a591930b4b78f718c501d30c25e8555811))
* **homepage:** restore linear issue branch auto-selection ([#342](https://github.com/croll83/companion/issues/342)) ([01936e4](https://github.com/croll83/companion/commit/01936e4de89bd925c71d13034c91c95560b5e517))
* **integrations:** refine linear settings flow and home card UX ([#328](https://github.com/croll83/companion/issues/328)) ([443b3ec](https://github.com/croll83/companion/commit/443b3ecef48565f13d27c0a913d4504d1d0ef66e))
* **keepalive:** add Codex disconnect debounce and enable headless proactive keepalive ([#635](https://github.com/croll83/companion/issues/635)) ([a0d4e52](https://github.com/croll83/companion/commit/a0d4e5263820fefc2bb6beaf6aeb1903052b568d))
* **landing:** focus messaging on codex, mcp, terminal and secure remote setup ([#237](https://github.com/croll83/companion/issues/237)) ([80759a7](https://github.com/croll83/companion/commit/80759a7ed3209d8aebf1e108d3e0c68d7bb8824f))
* **linear:** add server-side cache to prevent API rate limiting ([#352](https://github.com/croll83/companion/issues/352)) ([843b585](https://github.com/croll83/companion/commit/843b5857a3aefd5ee304fa05aa60fa09d8add1b9))
* **linear:** log webhook acceptance and rejection ([#612](https://github.com/croll83/companion/issues/612)) ([08e495b](https://github.com/croll83/companion/commit/08e495b3ac06323d1113a43328682deedeac373d))
* **linear:** refresh OAuth configured state after saving credentials ([#495](https://github.com/croll83/companion/issues/495)) ([db5998a](https://github.com/croll83/companion/commit/db5998a2752f0188432d4c726dc8d1fbc8768cca))
* **linear:** show only active issues and prioritize backlog ([#346](https://github.com/croll83/companion/issues/346)) ([c2a6e1a](https://github.com/croll83/companion/commit/c2a6e1a0b8d22d032b516a186d5e23db906fdfc2))
* **linear:** thread connectionId through CreateIssueModal for multi-connection support ([#498](https://github.com/croll83/companion/issues/498)) ([ccb8881](https://github.com/croll83/companion/commit/ccb8881066bafe9664f7cf3822f528d840499df1))
* make service stop actually stop on macOS and refresh stale update checks ([#192](https://github.com/croll83/companion/issues/192)) ([f608f64](https://github.com/croll83/companion/commit/f608f64887bf78b2cca909aa20bd87e4a897ce94))
* **model-switch:** kill+relaunch CLI when user changes model ([a775a7f](https://github.com/croll83/companion/commit/a775a7f5f48cba3ffd7e4e5037ddd00156b01130))
* **orchestrator,ws-bridge:** prevent mass session relaunch on restart ([3da3339](https://github.com/croll83/companion/commit/3da3339d7f2029cf07c6a55d81624417cd9ffaa4))
* **orchestrator:** disable proactive keepalive to prevent RAM exhaustion ([d370b03](https://github.com/croll83/companion/commit/d370b0376c6c2e934c9afa7737e2cfd1b977f754))
* **orchestrator:** prevent PID recycling from blocking Docker session relaunch ([#589](https://github.com/croll83/companion/issues/589)) ([5e76c50](https://github.com/croll83/companion/commit/5e76c50051f70efa0bd827b3ae252e48d3afa0d1))
* prevent WebSocket connection cycling and output replay ([#494](https://github.com/croll83/companion/issues/494)) ([91e2a22](https://github.com/croll83/companion/commit/91e2a22c039973e63031ebc8dcbdd92323254d8a))
* **prompts:** expand prompt editor workspace ([#640](https://github.com/croll83/companion/issues/640)) ([5288314](https://github.com/croll83/companion/commit/52883144858f62d6f9b418c00432279f28d119d4))
* **protocol:** surface backend protocol drift early ([#559](https://github.com/croll83/companion/issues/559)) ([dc43fb9](https://github.com/croll83/companion/commit/dc43fb9ad285dba8a1e13f1f56566d32690a5f96))
* remove vibe alias, update repo URLs to companion ([#30](https://github.com/croll83/companion/issues/30)) ([4f7b47c](https://github.com/croll83/companion/commit/4f7b47cba86c278e89fe81292fea9b8b3e75c035))
* **repo:** add tailored greptile code review rules ([#258](https://github.com/croll83/companion/issues/258)) ([2030e55](https://github.com/croll83/companion/commit/2030e553015800b757716393ada8fe2b1527f5bf))
* scope permission requests to their session tab ([#35](https://github.com/croll83/companion/issues/35)) ([ef9f41c](https://github.com/croll83/companion/commit/ef9f41c8589e382de1db719984931bc4e91aeb11))
* **server:** base new branches on origin/{defaultBranch} instead of stale local ref ([#334](https://github.com/croll83/companion/issues/334)) ([0a736f4](https://github.com/croll83/companion/commit/0a736f4f224db0a79aaca329a70f24f7b7e1b5e7))
* **server:** map container repo root to host path ([#348](https://github.com/croll83/companion/issues/348)) ([c29f967](https://github.com/croll83/companion/commit/c29f9671d4dcdda876a999906f0e6fd63da8bd27))
* **server:** prevent settings undefined overwrite crash ([#327](https://github.com/croll83/companion/issues/327)) ([9173ee2](https://github.com/croll83/companion/commit/9173ee2ed959a6333fb180d3e34f4deaa180c0d9))
* **server:** resolve branch from containerized session git state ([#340](https://github.com/croll83/companion/issues/340)) ([304092d](https://github.com/croll83/companion/commit/304092df1c2e3ce8eceaa3c2c39917beb94b2cdb))
* **server:** support usage limits on Linux and Docker ([#540](https://github.com/croll83/companion/issues/540)) ([70e5d4e](https://github.com/croll83/companion/commit/70e5d4e51ad699a45cae89c1288d7f6101889b17))
* **session:** fetch remote refs before worktree branch creation (THE-218) ([#460](https://github.com/croll83/companion/issues/460)) ([0050884](https://github.com/croll83/companion/commit/0050884dc07c3ec04a373be388e85f1ca28c2b97))
* **settings:** correct Anthropic model ID from claude-sonnet-4.6 to claude-sonnet-4-6 ([#503](https://github.com/croll83/companion/issues/503)) ([186aa77](https://github.com/croll83/companion/commit/186aa77c631a5d0c96ce96d41b7342e28b3b7024))
* **settings:** correct auto-renaming helper copy ([#230](https://github.com/croll83/companion/issues/230)) ([5da1586](https://github.com/croll83/companion/commit/5da15865508e6ae5bbcda45e149f64bc966b141c))
* **settings:** disable auto-deny dangerous tools by default ([#513](https://github.com/croll83/companion/issues/513)) ([4c9be30](https://github.com/croll83/companion/commit/4c9be30104dea84462daca03f52d079d697e2859))
* **settings:** open update overlay on update restart ([#356](https://github.com/croll83/companion/issues/356)) ([2c7989e](https://github.com/croll83/companion/commit/2c7989ee8242c95eebced7cc712a0191271f79e9))
* show pasted images in chat history ([#32](https://github.com/croll83/companion/issues/32)) ([46365be](https://github.com/croll83/companion/commit/46365be45ae8b325100ed296617455c105d4d52e))
* **sidebar:** nest notification toggles behind disclosure ([#207](https://github.com/croll83/companion/issues/207)) ([87e71b8](https://github.com/croll83/companion/commit/87e71b8f5bf3e47c96421bca315ac412934a7dc2))
* **sidebar:** prevent hover overlay and restore archived click ([#370](https://github.com/croll83/companion/issues/370)) ([56abbc1](https://github.com/croll83/companion/commit/56abbc1ca11b5ff34d0a2c1350740d697640b6d9))
* **sidebar:** reconcile client sessions with server on poll ([#621](https://github.com/croll83/companion/issues/621)) ([177af4b](https://github.com/croll83/companion/commit/177af4be321411dad1c1fe3683fd805e6beaa06c))
* **sidebar:** separate scheduled runs from regular sessions ([#284](https://github.com/croll83/companion/issues/284)) ([cc0f042](https://github.com/croll83/companion/commit/cc0f042472363e40410728c550a7e6e2275ab80b))
* **tailscale:** add operator mode detection + DNS reachability checks ([#483](https://github.com/croll83/companion/issues/483)) ([d7a1460](https://github.com/croll83/companion/commit/d7a1460ac0864c7970970fcfcc0d8c7e1237eff2))
* **task-panel:** enable scrolling for long MCP sections ([#204](https://github.com/croll83/companion/issues/204)) ([b98abbb](https://github.com/croll83/companion/commit/b98abbbea4355c7e91d4dc322e53e638f4e4c542))
* **tests:** stabilize SessionEditorPane refresh assertion ([#466](https://github.com/croll83/companion/issues/466)) ([c244ed8](https://github.com/croll83/companion/commit/c244ed86b5144a8ab1b3729be208fe5ba6278b9f))
* **test:** stabilize system process expansion assertion ([c73da13](https://github.com/croll83/companion/commit/c73da13c8bbac783d5f5292e9ea31dc838dc63f3))
* **topbar:** hide context button on home page ([#317](https://github.com/croll83/companion/issues/317)) ([e5152e5](https://github.com/croll83/companion/commit/e5152e573ffc43ee5ad9aecc7bd76c937dd03d79))
* **topbar:** improve diff badge contrast in dark mode ([#359](https://github.com/croll83/companion/issues/359)) ([a995aa1](https://github.com/croll83/companion/commit/a995aa1568576905c6b6e9702b5b5f5cc3ca4527))
* **topbar:** prevent Session tab from being clipped on Android ([#581](https://github.com/croll83/companion/issues/581)) ([ee231c5](https://github.com/croll83/companion/commit/ee231c558bfb826942a3d96ce9c2c7b81ffb0043))
* **topbar:** sample active tab color from underlying surface ([#315](https://github.com/croll83/companion/issues/315)) ([ebce0ec](https://github.com/croll83/companion/commit/ebce0ec12b5280ac46a8b63b4511202801009fcc))
* track all commits in release-please, not just web/ ([#27](https://github.com/croll83/companion/issues/27)) ([d49f649](https://github.com/croll83/companion/commit/d49f64996d02807baf0482ce3c3607ae59f78638))
* **ui:** address review comments - stray 0 render, concurrent progress clearing ([#265](https://github.com/croll83/companion/issues/265)) ([6dfdee0](https://github.com/croll83/companion/commit/6dfdee0dbd25bc896e2c3ef37727021130da1808))
* **ui:** cap textarea height and add overflow scroll for long prompts ([#285](https://github.com/croll83/companion/issues/285)) ([2b26bc7](https://github.com/croll83/companion/commit/2b26bc7b4122d22d29c821d9e1db29cce7dfbc64))
* **ui:** dock session terminal inside workspace and prioritize docker target ([#302](https://github.com/croll83/companion/issues/302)) ([b3f0dd4](https://github.com/croll83/companion/commit/b3f0dd4196af53fd05fd8c432afdc40547a3f2c9))
* **ui:** hide Linear context bar when Linear is not configured ([#339](https://github.com/croll83/companion/issues/339)) ([cd4f55f](https://github.com/croll83/companion/commit/cd4f55f83d9ca166368680c6303c93c3b354f782))
* **ui:** improve thinking, tool results, and question prompts ([#321](https://github.com/croll83/companion/issues/321)) ([5c3dd7c](https://github.com/croll83/companion/commit/5c3dd7c501bc23b52c56fee6d5a3995545f8730b))
* **ui:** keep session action controls visible on mobile ([#247](https://github.com/croll83/companion/issues/247)) ([209ac9a](https://github.com/croll83/companion/commit/209ac9a3f2d5bd99e3e2dbe46dc9eb7b10e40082))
* **ui:** limit auto-approve notifications to one with dismiss button ([#504](https://github.com/croll83/companion/issues/504)) ([6fb15a0](https://github.com/croll83/companion/commit/6fb15a0ebe1790cef1368dc80af0a9eb0da6c7d1))
* **ui:** move terminal, settings, and environments to full pages ([#224](https://github.com/croll83/companion/issues/224)) ([be1de35](https://github.com/croll83/companion/commit/be1de35e816ac782d4ba5c948f0b00abf0641f75))
* **ui:** redesign chat blocks inline and fix streaming message duplication ([#597](https://github.com/croll83/companion/issues/597)) ([6735a9a](https://github.com/croll83/companion/commit/6735a9a6482c650c36ffb280448a00148f1c8b12))
* **update:** add full-screen overlay with auto-refresh after update ([#349](https://github.com/croll83/companion/issues/349)) ([f988b14](https://github.com/croll83/companion/commit/f988b142ea5458cb6654211a24e7cd02d7ee02da))
* use correct secret name NPM_PUBLISH_TOKEN in publish workflow ([e296ab0](https://github.com/croll83/companion/commit/e296ab0fabd6345b1f21c7094ca1f8d6f6af79cb))
* use correct secret name NPM_PUBLISH_TOKEN in publish workflow ([#26](https://github.com/croll83/companion/issues/26)) ([61eed5a](https://github.com/croll83/companion/commit/61eed5addd6e332fac360d9ae8239f1b0f93868e))
* use random suffixes for worktree branch names ([#88](https://github.com/croll83/companion/issues/88)) ([0b79f9a](https://github.com/croll83/companion/commit/0b79f9af172595cb84810b5d4cd65e0ed9c8e23d))
* **web:** add auth header to UpdateOverlay server poll ([#410](https://github.com/croll83/companion/issues/410)) ([86e26cb](https://github.com/croll83/companion/commit/86e26cb0a3983b5c5c39aa3a60276bdedf17629a))
* **web:** always generate unique branch names for worktrees with forceNew ([#131](https://github.com/croll83/companion/issues/131)) ([cd62d4a](https://github.com/croll83/companion/commit/cd62d4ac8fae0b56cdef0ff850eab4a8c707f99b))
* **web:** broadcast session name update on manual rename ([#427](https://github.com/croll83/companion/issues/427)) ([e3479b8](https://github.com/croll83/companion/commit/e3479b8ca0018014f6bd3121246d047ee292125e))
* **web:** chat scroll and composer visibility in plan mode ([#55](https://github.com/croll83/companion/issues/55)) ([4cff10c](https://github.com/croll83/companion/commit/4cff10cde297b7142c088584b6dd83060902c526))
* **web:** compare file diffs against default branch ([#226](https://github.com/croll83/companion/issues/226)) ([b437d2c](https://github.com/croll83/companion/commit/b437d2c5705ee32cb4e7964dd1d33113d3470f9d))
* **web:** decouple Saved Prompts page from session cwd and add grouped view ([#450](https://github.com/croll83/companion/issues/450)) ([c87cd27](https://github.com/croll83/companion/commit/c87cd2799c341ec44e760721df6a2721f0a3c1d0))
* **web:** deduplicate messages on WebSocket reconnection ([#150](https://github.com/croll83/companion/issues/150)) ([a81bb3d](https://github.com/croll83/companion/commit/a81bb3d878957f1f18234a5f9194d1d8064f795c))
* **web:** default folder picker to home directory instead of server cwd ([#122](https://github.com/croll83/companion/issues/122)) ([7b8a4c7](https://github.com/croll83/companion/commit/7b8a4c71f32c68ffcc907269e88b3711c0d5af7a))
* **web:** enable codex web search when internet toggle is on ([#135](https://github.com/croll83/companion/issues/135)) ([8d9f0b0](https://github.com/croll83/companion/commit/8d9f0b002dcafcfc020862cb107777d75fc2580e))
* **web:** fetch and pull selected branch on session create ([#137](https://github.com/croll83/companion/issues/137)) ([9cdbbe1](https://github.com/croll83/companion/commit/9cdbbe1e151f024bd41f60e20c60e2f092ba7014))
* **web:** fix Codex approval policy and Composer mode labels ([#106](https://github.com/croll83/companion/issues/106)) ([fd5c2f1](https://github.com/croll83/companion/commit/fd5c2f15b144eb2ae9ec809fdb6ee19e797dc15a))
* **web:** fix Codex session reconnection Transport closed errors ([#431](https://github.com/croll83/companion/issues/431)) ([c559f79](https://github.com/croll83/companion/commit/c559f7910c4d18b83b343af99ef7c932e66cce66))
* **web:** fix plan display colors broken in light mode ([#417](https://github.com/croll83/companion/issues/417)) ([90f6e81](https://github.com/croll83/companion/commit/90f6e8182af098027610bc89481bb7c87c0038f3))
* **web:** fix session auto-rename and add blur-to-focus animation ([#86](https://github.com/croll83/companion/issues/86)) ([6d3c91f](https://github.com/croll83/companion/commit/6d3c91f73a65054e2c15727e90ca554af70eed28))
* **web:** fix WritableStream locked race condition in Codex adapter ([b43569d](https://github.com/croll83/companion/commit/b43569dbb3d154a303d60ec6bc2007b5a7bcedea))
* **web:** flush pending messages when attaching Codex adapter ([#433](https://github.com/croll83/companion/issues/433)) ([86a25ff](https://github.com/croll83/companion/commit/86a25ffde7ce7c8672367607352508bcc222b08a))
* **web:** handle Codex ExitPlanMode as dedicated permission request ([#430](https://github.com/croll83/companion/issues/430)) ([bde2d11](https://github.com/croll83/companion/commit/bde2d11b5234faa9f6889d78133ef3dc2ae182ad))
* **web:** improve light mode contrast ([#89](https://github.com/croll83/companion/issues/89)) ([7ac7886](https://github.com/croll83/companion/commit/7ac7886fc6305e3ec45698a1c7c91b72a91c7c44))
* **web:** improve responsive design across all components ([#85](https://github.com/croll83/companion/issues/85)) ([0750fbb](https://github.com/croll83/companion/commit/0750fbbbe456d79bc104fdbdaf8f08e8795a3b62))
* **web:** isolate worktree sessions with proper branch-tracking ([#74](https://github.com/croll83/companion/issues/74)) ([764d7a7](https://github.com/croll83/companion/commit/764d7a7f5391a686408a8542421f771da341d5db))
* **web:** polyfill localStorage for Node.js 22+ ([#149](https://github.com/croll83/companion/issues/149)) ([602c684](https://github.com/croll83/companion/commit/602c6841f03677ec3f419860469e39b791968de6))
* **web:** prevent Codex Docker sessions from becoming zombie/unreachable ([#449](https://github.com/croll83/companion/issues/449)) ([db947f5](https://github.com/croll83/companion/commit/db947f57989d676e1b40f44a7c7014cffb5fed19))
* **web:** prevent horizontal scroll on Android Chrome ([#443](https://github.com/croll83/companion/issues/443)) ([cc4743c](https://github.com/croll83/companion/commit/cc4743ce3112f0e523e7dd688a7ec8a008f73e57))
* **web:** prevent iOS auto-zoom on mobile input focus ([#102](https://github.com/croll83/companion/issues/102)) ([18ee23f](https://github.com/croll83/companion/commit/18ee23f6f1674fbcf5e1be25f8c4e23510bc12b5))
* **web:** prevent mobile keyboard layout shift and iOS zoom on branch selector ([#159](https://github.com/croll83/companion/issues/159)) ([4276afd](https://github.com/croll83/companion/commit/4276afd4390808d9d040555652c80bd1461c45b7))
* **web:** refresh git branch tracking after session start ([#195](https://github.com/croll83/companion/issues/195)) ([c3cb47b](https://github.com/croll83/companion/commit/c3cb47b56257b866b76abbb66709694cb26e0925))
* **web:** resolve [object Object] display for Codex file edit results ([#133](https://github.com/croll83/companion/issues/133)) ([9cc21a7](https://github.com/croll83/companion/commit/9cc21a78064cf07bb90174dd87bbfbd367516c90))
* **web:** resolve original repo root for worktree sessions in sidebar grouping ([#120](https://github.com/croll83/companion/issues/120)) ([8925ac9](https://github.com/croll83/companion/commit/8925ac9f540b3cd2520268539d21b0267b2dadb1))
* **web:** send full Linear ticket description in session prompt ([#435](https://github.com/croll83/companion/issues/435)) ([bd9745a](https://github.com/croll83/companion/commit/bd9745a81b43fccb843a32d9a842e6c04e7fb8b5))
* **web:** session reconnection with auto-relaunch and persist ([#49](https://github.com/croll83/companion/issues/49)) ([f58e542](https://github.com/croll83/companion/commit/f58e5428847a342069e6790fa7d70f190bc5f396))
* **web:** stable session ordering — sort by creation date only ([#173](https://github.com/croll83/companion/issues/173)) ([05c3a06](https://github.com/croll83/companion/commit/05c3a0652b823c5ca20b233be164a899f9920caf))
* **web:** unset CLAUDECODE env var to prevent CLI nesting guard rejec… ([#181](https://github.com/croll83/companion/issues/181)) ([75e264a](https://github.com/croll83/companion/commit/75e264a0be975dadbf3d56e64b990e0e07b12777))
* **web:** use --resume on CLI relaunch to restore conversation context ([#46](https://github.com/croll83/companion/issues/46)) ([3e2b5bd](https://github.com/croll83/companion/commit/3e2b5bdd39bd265ca5675784227a9f1b4f2a8aa3))
* **windows:** add platform guards and prefer where over which ([#512](https://github.com/croll83/companion/issues/512)) ([08464f5](https://github.com/croll83/companion/commit/08464f5e2b82153a4218ebbad10f4efdf3f0c81a))
* **workbench:** remove terminal and session extras ([#632](https://github.com/croll83/companion/issues/632)) ([9b5e675](https://github.com/croll83/companion/commit/9b5e67535233acb987f60348a7f3d90d6f76f83c))
* **ws-bridge:** broadcast permissionMode changes from CLI to browsers ([#639](https://github.com/croll83/companion/issues/639)) ([4c9dbab](https://github.com/croll83/companion/commit/4c9dbab91094d0d83a04c79681e6e153d7f17652))
* **ws-bridge:** don't auto-relaunch on browser connect ([7e778f1](https://github.com/croll83/companion/commit/7e778f19afb90ad4a153eb9e88ee7a93556955c8))
* **ws-bridge:** prevent CLI session_id from overwriting Companion ID ([#580](https://github.com/croll83/companion/issues/580)) ([bc72ff1](https://github.com/croll83/companion/commit/bc72ff1859a9a4041702bcc73685ea8964c11ed4))
* **ws-bridge:** remove all auto-relaunch from disconnect handlers ([4760d9b](https://github.com/croll83/companion/commit/4760d9b8e0a14245531a49f75e3c78ee09bd47cf))
* **ws-bridge:** repair state machine transitions and prevent memory leaks ([#590](https://github.com/croll83/companion/issues/590)) ([245a29b](https://github.com/croll83/companion/commit/245a29ba44d194211ed187180ee056a97e216e07))
* **ws:** add durable replay cursors and idempotent message handling ([#232](https://github.com/croll83/companion/issues/232)) ([fba76e7](https://github.com/croll83/companion/commit/fba76e730ea5398a2df9dbda2167c32f49c7668f))
* **ws:** address greptile reconnect race feedback ([#549](https://github.com/croll83/companion/issues/549)) ([ea76aab](https://github.com/croll83/companion/commit/ea76aabb8a848068f6cfba3a5993a12bbf980079))
* **ws:** address greptile reconnect race feedback ([#551](https://github.com/croll83/companion/issues/551)) ([d77d0ff](https://github.com/croll83/companion/commit/d77d0ff18ea955faa7add952a27bd687cea0e0d1))
* **ws:** reconnect current session after visibility restore ([#547](https://github.com/croll83/companion/issues/547)) ([0cc1cc6](https://github.com/croll83/companion/commit/0cc1cc6bf46f5eda5ebd25d4e9511ad255024ede))


### Reverts

* **plugins:** remove event-driven plugin runtime ([#260](https://github.com/croll83/companion/issues/260)) ([ea8011a](https://github.com/croll83/companion/commit/ea8011a714b9bdac096eb7bce8a6eca9b71e0eb1))


### Code Refactoring

* **agents:** remove Vercel Chat SDK entirely, keep webhooks + Linear Agent SDK ([#493](https://github.com/croll83/companion/issues/493)) ([64a39f6](https://github.com/croll83/companion/commit/64a39f6d01746fa3894b062e5a23d154f7e668bb))
* **assistant:** remove Companion assistant feature ([#305](https://github.com/croll83/companion/issues/305)) ([7888288](https://github.com/croll83/companion/commit/7888288fb1515dd97c8db807e4d5e763ab087bd3))
* Code redundancy reduction ([#610](https://github.com/croll83/companion/issues/610)) ([c256360](https://github.com/croll83/companion/commit/c256360d6db3846e4110f1232c047ef16f939906))
* **frontend:** stabilize frontend with dead code removal, memory leak fixes, and component extraction ([#375](https://github.com/croll83/companion/issues/375)) ([b232a2e](https://github.com/croll83/companion/commit/b232a2e709ae71d0109fdcf8dfe0d7d51c202a83))
* improve type safety by fixing CLIMessage discriminated union ([#83](https://github.com/croll83/companion/issues/83)) ([2f922ef](https://github.com/croll83/companion/commit/2f922efb012b52bf6c7f49c7e6a193b3bc609e0d))
* **linear:** separate OAuth Apps from Tickets integration ([#607](https://github.com/croll83/companion/issues/607)) ([6710519](https://github.com/croll83/companion/commit/6710519081bcbde1c785c34075b9a56c5b52d898))
* rebrand the-vibe-companion to the-companion ([#162](https://github.com/croll83/companion/issues/162)) ([1bd18f1](https://github.com/croll83/companion/commit/1bd18f155aa3cd3079c0971ba980a1e6f154fb70))
* **server:** decompose ws-bridge into event pipeline ([#535](https://github.com/croll83/companion/issues/535)) ([5059845](https://github.com/croll83/companion/commit/5059845e73f9c2bff63ac9c4c8358fbccc5be06e))
* **server:** extract SessionOrchestrator for unified session lifecycle ([#533](https://github.com/croll83/companion/issues/533)) ([945b596](https://github.com/croll83/companion/commit/945b596423695c13e15d9fd0ff117a25d43a69a1))
* **server:** introduce unified IBackendAdapter for Claude & Codex ([#543](https://github.com/croll83/companion/issues/543)) ([18337b8](https://github.com/croll83/companion/commit/18337b824b8d1465eb7fca67c9002729dee764bb))
* **server:** modularize routes and ws bridge architecture ([#379](https://github.com/croll83/companion/issues/379)) ([3043e1b](https://github.com/croll83/companion/commit/3043e1bbffac5bc02c8a25dbdeba1e4f31177a65))
* **store:** migrate frontend store to domain-based slice architecture ([#534](https://github.com/croll83/companion/issues/534)) ([08739a8](https://github.com/croll83/companion/commit/08739a8df1593c553ae958727d81a7df92acd43e))
* **ui:** redesign sidebar session list for better visual hierarchy ([#539](https://github.com/croll83/companion/issues/539)) ([728702e](https://github.com/croll83/companion/commit/728702ec791aa3ff0d0b14879a3b68c8c952144d))

## [0.96.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.95.0...the-companion-v0.96.0) (2026-04-02)


### Features

* **ui:** add ActivityTray floating component for background agents and tasks ([#638](https://github.com/The-Vibe-Company/companion/issues/638)) ([abdfb4b](https://github.com/The-Vibe-Company/companion/commit/abdfb4bc7e096e810bde30b3cac844ceb2d8f469))


### Bug Fixes

* **codex:** handle unhandled Codex notification methods to prevent protocol drift warnings ([#637](https://github.com/The-Vibe-Company/companion/issues/637)) ([e0c242d](https://github.com/The-Vibe-Company/companion/commit/e0c242dd1b0c94ff5ddbf3f8e7e706ce6d5cd506))
* **keepalive:** add Codex disconnect debounce and enable headless proactive keepalive ([#635](https://github.com/The-Vibe-Company/companion/issues/635)) ([a0d4e52](https://github.com/The-Vibe-Company/companion/commit/a0d4e5263820fefc2bb6beaf6aeb1903052b568d))
* **prompts:** expand prompt editor workspace ([#640](https://github.com/The-Vibe-Company/companion/issues/640)) ([5288314](https://github.com/The-Vibe-Company/companion/commit/52883144858f62d6f9b418c00432279f28d119d4))
* **ws-bridge:** broadcast permissionMode changes from CLI to browsers ([#639](https://github.com/The-Vibe-Company/companion/issues/639)) ([4c9dbab](https://github.com/The-Vibe-Company/companion/commit/4c9dbab91094d0d83a04c79681e6e153d7f17652))

## [0.95.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.94.0...the-companion-v0.95.0) (2026-04-01)


### Features

* **keepalive:** proactive CLI relaunch when frontend is disconnected ([#634](https://github.com/The-Vibe-Company/companion/issues/634)) ([6a0e7c5](https://github.com/The-Vibe-Company/companion/commit/6a0e7c599c1700ca750fee2b6ad93f8aed362e99))


### Bug Fixes

* **workbench:** remove terminal and session extras ([#632](https://github.com/The-Vibe-Company/companion/issues/632)) ([9b5e675](https://github.com/The-Vibe-Company/companion/commit/9b5e67535233acb987f60348a7f3d90d6f76f83c))

## [0.94.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.93.0...the-companion-v0.94.0) (2026-03-27)


### Features

* **settings:** add provider token configuration for Claude Code and Codex ([#623](https://github.com/The-Vibe-Company/companion/issues/623)) ([a555985](https://github.com/The-Vibe-Company/companion/commit/a5559854b55b9605a0203a1ac07a998696487ddf))

## [0.93.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.92.5...the-companion-v0.93.0) (2026-03-27)


### Features

* **claude:** support channels protocol updates ([#613](https://github.com/The-Vibe-Company/companion/issues/613)) ([5baccb1](https://github.com/The-Vibe-Company/companion/commit/5baccb13ba0b87d2dfcaa9e0241951ca9febc684))
* **onboarding:** add provider setup wizard for Claude Code and Codex ([#615](https://github.com/The-Vibe-Company/companion/issues/615)) ([c2f2b55](https://github.com/The-Vibe-Company/companion/commit/c2f2b55118cb576532746cbde87eab4de4b87001))
* **recording-hub:** add hidden recording hub for replay, compat testing, and diagnostics ([#617](https://github.com/The-Vibe-Company/companion/issues/617)) ([6f6d411](https://github.com/The-Vibe-Company/companion/commit/6f6d411cc4e7cb7d16216f179212ef7ea44e4a40))


### Bug Fixes

* **linear:** log webhook acceptance and rejection ([#612](https://github.com/The-Vibe-Company/companion/issues/612)) ([08e495b](https://github.com/The-Vibe-Company/companion/commit/08e495b3ac06323d1113a43328682deedeac373d))
* **sidebar:** reconcile client sessions with server on poll ([#621](https://github.com/The-Vibe-Company/companion/issues/621)) ([177af4b](https://github.com/The-Vibe-Company/companion/commit/177af4be321411dad1c1fe3683fd805e6beaa06c))


### Code Refactoring

* Code redundancy reduction ([#610](https://github.com/The-Vibe-Company/companion/issues/610)) ([c256360](https://github.com/The-Vibe-Company/companion/commit/c256360d6db3846e4110f1232c047ef16f939906))

## [0.92.5](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.92.4...the-companion-v0.92.5) (2026-03-18)


### Code Refactoring

* **linear:** separate OAuth Apps from Tickets integration ([#607](https://github.com/The-Vibe-Company/companion/issues/607)) ([6710519](https://github.com/The-Vibe-Company/companion/commit/6710519081bcbde1c785c34075b9a56c5b52d898))

## [0.92.4](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.92.3...the-companion-v0.92.4) (2026-03-18)


### Bug Fixes

* **claude-adapter:** re-apply user echo drop fix reverted by [#589](https://github.com/The-Vibe-Company/companion/issues/589) ([#605](https://github.com/The-Vibe-Company/companion/issues/605)) ([ee65392](https://github.com/The-Vibe-Company/companion/commit/ee653928150ce7877d2baf79230dafbc5c9e3f84))

## [0.92.3](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.92.2...the-companion-v0.92.3) (2026-03-18)


### Bug Fixes

* **docker:** preserve containers on idle-kill and increase default timeout to 24h ([#602](https://github.com/The-Vibe-Company/companion/issues/602)) ([7f5eab2](https://github.com/The-Vibe-Company/companion/commit/7f5eab2924686b3cbfebf1abf94951a361a13d13))

## [0.92.2](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.92.1...the-companion-v0.92.2) (2026-03-18)


### Bug Fixes

* **orchestrator:** prevent PID recycling from blocking Docker session relaunch ([#589](https://github.com/The-Vibe-Company/companion/issues/589)) ([5e76c50](https://github.com/The-Vibe-Company/companion/commit/5e76c50051f70efa0bd827b3ae252e48d3afa0d1))

## [0.92.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.92.0...the-companion-v0.92.1) (2026-03-17)


### Bug Fixes

* **ui:** redesign chat blocks inline and fix streaming message duplication ([#597](https://github.com/The-Vibe-Company/companion/issues/597)) ([6735a9a](https://github.com/The-Vibe-Company/companion/commit/6735a9a6482c650c36ffb280448a00148f1c8b12))

## [0.92.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.91.0...the-companion-v0.92.0) (2026-03-17)


### Features

* **docker:** add standalone docker-compose CLI to default image ([#598](https://github.com/The-Vibe-Company/companion/issues/598)) ([d9611da](https://github.com/The-Vibe-Company/companion/commit/d9611dade088b9f5c2726e90eea2a8ae12175147))

## [0.91.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.90.2...the-companion-v0.91.0) (2026-03-17)


### Features

* **docker:** add Docker-in-Docker and PostgreSQL to default image ([#596](https://github.com/The-Vibe-Company/companion/issues/596)) ([1bbfda0](https://github.com/The-Vibe-Company/companion/commit/1bbfda01943f798c877dd13759298efb6d32a0a5))
* **linear:** support multi-agent OAuth with per-wizard staging slots and UI redesign ([#586](https://github.com/The-Vibe-Company/companion/issues/586)) ([0b2d38a](https://github.com/The-Vibe-Company/companion/commit/0b2d38a8b874f666c5f97632c26f4db49884a3ca))
* **platform:** Railway deploy config, Resend emails, postgres.js driver ([#594](https://github.com/The-Vibe-Company/companion/issues/594)) ([eb64cb0](https://github.com/The-Vibe-Company/companion/commit/eb64cb0510a205c86964830592b4a5fcc9b99016))
* **ui:** add reconnection indicator for CLI sessions ([#593](https://github.com/The-Vibe-Company/companion/issues/593)) ([cbaba1d](https://github.com/The-Vibe-Company/companion/commit/cbaba1de28cfdaaa32a6b2acc35e9de651c3daab))


### Bug Fixes

* **claude-adapter:** drop CLI user echo messages to prevent raw JSON in chat UI ([#592](https://github.com/The-Vibe-Company/companion/issues/592)) ([3368136](https://github.com/The-Vibe-Company/companion/commit/33681360e09c056f1e9f50d039209a5ce85ffc8b))
* **codex:** resolve transport disconnect race causing stuck sessions on page refresh ([#595](https://github.com/The-Vibe-Company/companion/issues/595)) ([dd79e21](https://github.com/The-Vibe-Company/companion/commit/dd79e213d9cb6f04a920faa108a2af862728ecd1))
* **ws-bridge:** repair state machine transitions and prevent memory leaks ([#590](https://github.com/The-Vibe-Company/companion/issues/590)) ([245a29b](https://github.com/The-Vibe-Company/companion/commit/245a29ba44d194211ed187180ee056a97e216e07))

## [0.90.2](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.90.1...the-companion-v0.90.2) (2026-03-16)


### Bug Fixes

* **codex:** improve reconnection reliability and prevent message loss ([#584](https://github.com/The-Vibe-Company/companion/issues/584)) ([273f86d](https://github.com/The-Vibe-Company/companion/commit/273f86da9e7c0267aa705c0b52e640dc4a02cf6a))

## [0.90.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.90.0...the-companion-v0.90.1) (2026-03-16)


### Bug Fixes

* **topbar:** prevent Session tab from being clipped on Android ([#581](https://github.com/The-Vibe-Company/companion/issues/581)) ([ee231c5](https://github.com/The-Vibe-Company/companion/commit/ee231c558bfb826942a3d96ce9c2c7b81ffb0043))
* **ws-bridge:** prevent CLI session_id from overwriting Companion ID ([#580](https://github.com/The-Vibe-Company/companion/issues/580)) ([bc72ff1](https://github.com/The-Vibe-Company/companion/commit/bc72ff1859a9a4041702bcc73685ea8964c11ed4))

## [0.90.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.89.1...the-companion-v0.90.0) (2026-03-15)


### Features

* **task-panel:** redesign context panel with collapsible sections, design tokens, and accessibility ([#576](https://github.com/The-Vibe-Company/companion/issues/576)) ([a95145d](https://github.com/The-Vibe-Company/companion/commit/a95145d750fcb4272846373f4b93613cc1a84647))

## [0.89.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.89.0...the-companion-v0.89.1) (2026-03-15)


### Bug Fixes

* **home:** eliminate layout shifts on homepage input ([#577](https://github.com/The-Vibe-Company/companion/issues/577)) ([0a5832a](https://github.com/The-Vibe-Company/companion/commit/0a5832a591930b4b78f718c501d30c25e8555811))

## [0.89.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.88.0...the-companion-v0.89.0) (2026-03-15)


### Features

* **home:** pro ChatGPT/Cursor-style homepage redesign ([#570](https://github.com/The-Vibe-Company/companion/issues/570)) ([d698ebb](https://github.com/The-Vibe-Company/companion/commit/d698ebb4f80a73f11c2ee947ccb0206f2b9e23b8))

## [0.88.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.87.0...the-companion-v0.88.0) (2026-03-15)


### Features

* add Linux systemd support for service install/uninstall ([#169](https://github.com/The-Vibe-Company/companion/issues/169)) ([73fb3f7](https://github.com/The-Vibe-Company/companion/commit/73fb3f721efde79fec50f9c74a4f078f821c35d3))
* add MCP server management support ([#198](https://github.com/The-Vibe-Company/companion/issues/198)) ([018cf1f](https://github.com/The-Vibe-Company/companion/commit/018cf1f65ea5e281c19a39367f8cccf14ac56c1f))
* Add permission & plan approval E2E tests ([#6](https://github.com/The-Vibe-Company/companion/issues/6)) ([8590a68](https://github.com/The-Vibe-Company/companion/commit/8590a68657f0a06e94795a179ad4bbedae782c63))
* add release-please for automated npm publishing ([#24](https://github.com/The-Vibe-Company/companion/issues/24)) ([93b24ee](https://github.com/The-Vibe-Company/companion/commit/93b24ee4a12b3f32e81f59a348b25e89aaa86dce))
* **agents:** add conversational chat SDK, cloud relay, and runs view ([#471](https://github.com/The-Vibe-Company/companion/issues/471)) ([e8420c8](https://github.com/The-Vibe-Company/companion/commit/e8420c824cc07b8bb374ec15b6b01653e94daef6))
* **agents:** add Linear Agent Interaction SDK integration ([#486](https://github.com/The-Vibe-Company/companion/issues/486)) ([64b838d](https://github.com/The-Vibe-Company/companion/commit/64b838de84c4c5b21ee4b43d6853f36975a6923b))
* **agents:** add per-agent chat platform credentials ([#477](https://github.com/The-Vibe-Company/companion/issues/477)) ([afb9557](https://github.com/The-Vibe-Company/companion/commit/afb95575615516600a284666f6f55c5c121e9650))
* **agents:** add reusable agent system with triggers, MCP, and scheduling ([#397](https://github.com/The-Vibe-Company/companion/issues/397)) ([1849d5d](https://github.com/The-Vibe-Company/companion/commit/1849d5d7c2a2b3d4036f8b2aebd1adc84f14258e))
* **ai-validator:** add actionable error reasons for AI validation failures ([#457](https://github.com/The-Vibe-Company/companion/issues/457)) ([ab5455e](https://github.com/The-Vibe-Company/companion/commit/ab5455e33d7c148a62e8abb81c31306b4ed3d50f))
* allow dev server access over Tailscale/LAN ([#33](https://github.com/The-Vibe-Company/companion/issues/33)) ([9599d7a](https://github.com/The-Vibe-Company/companion/commit/9599d7ad4e2823d51c8fa262e1dcd96eeb056244))
* **assistant:** add Companion — persistent AI assistant session ([#268](https://github.com/The-Vibe-Company/companion/issues/268)) ([ec0e90b](https://github.com/The-Vibe-Company/companion/commit/ec0e90b8b58f0ec09104590b182941a4d7c9b503))
* **browser:** add browser preview for containerized sessions ([#505](https://github.com/The-Vibe-Company/companion/issues/505)) ([2e61e76](https://github.com/The-Vibe-Company/companion/commit/2e61e768ec3a99dea37212fe39bff3681ededdc9))
* **browser:** add browser preview tab with dual-mode support (container VNC + host proxy) ([#508](https://github.com/The-Vibe-Company/companion/issues/508)) ([4a30f96](https://github.com/The-Vibe-Company/companion/commit/4a30f9699d7ccfa749a1c0cf0477dbc2b433b21f))
* claude.md update ([7fa4e7a](https://github.com/The-Vibe-Company/companion/commit/7fa4e7adfdc7c409cfeed4e8a11f237ff0572234))
* **cli:** add service install/uninstall and separate dev/prod ports ([#155](https://github.com/The-Vibe-Company/companion/issues/155)) ([a4e5ba6](https://github.com/The-Vibe-Company/companion/commit/a4e5ba6ced2cc8041f61b303b0205f36e50b7594))
* **cli:** add stop and restart service commands ([#185](https://github.com/The-Vibe-Company/companion/issues/185)) ([04da8e5](https://github.com/The-Vibe-Company/companion/commit/04da8e5a3d3f0e363f662cdd6bca6145eaec479f))
* **cli:** start and stop Companion via daemon service ([#201](https://github.com/The-Vibe-Company/companion/issues/201)) ([39e2b79](https://github.com/The-Vibe-Company/companion/commit/39e2b79a6dbb70e7c7dcaf3ccbaf2116ac26b43a))
* **codex:** add offline protocol compatibility guardrails and playground coverage ([#194](https://github.com/The-Vibe-Company/companion/issues/194)) ([bf0a43e](https://github.com/The-Vibe-Company/companion/commit/bf0a43e5fdc791166e76391c0ee1ad3cf18dae10))
* **codex:** add plan mode with runtime Auto↔Plan toggle ([#325](https://github.com/The-Vibe-Company/companion/issues/325)) ([21ef723](https://github.com/The-Vibe-Company/companion/commit/21ef7237b9666ebd4cc5689c5db05a4b26f10bdd))
* **composer:** pre-populate slash commands and skills on session creation ([#500](https://github.com/The-Vibe-Company/companion/issues/500)) ([79b4664](https://github.com/The-Vibe-Company/companion/commit/79b466417631ab9f345e05d6d3d55d1786cdf398))
* **containers:** add Codex CLI support in Docker sessions ([#290](https://github.com/The-Vibe-Company/companion/issues/290)) ([992604b](https://github.com/The-Vibe-Company/companion/commit/992604b229542de87cacd8547c7d74955b05c5d8))
* **containers:** implement workspace isolation and git auth seeding in Docker sessions ([d651cc3](https://github.com/The-Vibe-Company/companion/commit/d651cc3144f65c939bdcb91f7f6900951a161552))
* **containers:** pull Docker images from ghcr.io + session creation progress UI ([#281](https://github.com/The-Vibe-Company/companion/issues/281)) ([e87cfae](https://github.com/The-Vibe-Company/companion/commit/e87cfaed99010c37e12eca5adcaa30e8e5c07cb6))
* **containers:** replace git worktree isolation with Docker container-based sessions ([#277](https://github.com/The-Vibe-Company/companion/issues/277)) ([92a6172](https://github.com/The-Vibe-Company/companion/commit/92a6172db4bfa4bef613f21fa1bc243c848f7b9d))
* **containers:** seed git auth (gitconfig + gh token) in Docker sessions ([198be0e](https://github.com/The-Vibe-Company/companion/commit/198be0ef7465e3d355e34945fa67151e0457f096))
* Corriger menu dossier mobile et décalage clavier ([#151](https://github.com/The-Vibe-Company/companion/issues/151)) ([8068925](https://github.com/The-Vibe-Company/companion/commit/8068925f6a5ec5c6b7a40b36398bd4f9be04708d))
* **cron:** add scheduled task system for autonomous sessions ([#84](https://github.com/The-Vibe-Company/companion/issues/84)) ([e02c55a](https://github.com/The-Vibe-Company/companion/commit/e02c55a079bb0f81b71bc7a1fd44b23181d97bb1))
* Development environment setup ([#472](https://github.com/The-Vibe-Company/companion/issues/472)) ([99fed7c](https://github.com/The-Vibe-Company/companion/commit/99fed7c1e35315e9bcec79ebd937010019796e20))
* **diff:** add diff base setting (last commit vs default branch) ([#308](https://github.com/The-Vibe-Company/companion/issues/308)) ([2a7f427](https://github.com/The-Vibe-Company/companion/commit/2a7f4271ef021db67c5b57d6509fe54853e930cc))
* **diff:** use git diff as source of truth; show A/M/D status icons and deleted files ([#385](https://github.com/The-Vibe-Company/companion/issues/385)) ([d1e0db5](https://github.com/The-Vibe-Company/companion/commit/d1e0db5f9b94bd5fe055455bf6b4f69714e350f5))
* **docker:** add Cubic CLI to the-companion image ([#499](https://github.com/The-Vibe-Company/companion/issues/499)) ([2b45aaa](https://github.com/The-Vibe-Company/companion/commit/2b45aaa2790e41cff2c940adb26106ddf06729ef))
* **docker:** background image pulls and streaming creation progress ([#311](https://github.com/The-Vibe-Company/companion/issues/311)) ([f3a7a5e](https://github.com/The-Vibe-Company/companion/commit/f3a7a5e48bbb371b828f8ffe53c8ad3448f1c07b))
* e2e permissions plans ([#9](https://github.com/The-Vibe-Company/companion/issues/9)) ([53b38bf](https://github.com/The-Vibe-Company/companion/commit/53b38bfd4e773454492a3fea10e8db7ffd3fd768))
* **editor:** move VS Code editor to dedicated tab with host fallback ([#358](https://github.com/The-Vibe-Company/companion/issues/358)) ([c169027](https://github.com/The-Vibe-Company/companion/commit/c169027ae77f28b9d491c4172b1e01e2af95c3a7))
* Fix Diffs panel for worktree/relative paths and untracked files ([#165](https://github.com/The-Vibe-Company/companion/issues/165)) ([6810643](https://github.com/The-Vibe-Company/companion/commit/681064328d2bf3f4fc5c3a1867abc1536d2d54f3))
* **folder-picker:** redesign with accessibility, keyboard nav, breadcrumbs, and search ([#568](https://github.com/The-Vibe-Company/companion/issues/568)) ([2d76819](https://github.com/The-Vibe-Company/companion/commit/2d768195b60fead3853e02dd3c160987975e42dc))
* Hide successful no-output command results ([#139](https://github.com/The-Vibe-Company/companion/issues/139)) ([a66e386](https://github.com/The-Vibe-Company/companion/commit/a66e386491e6887c5684cd70f63cc49cac0a64b7))
* **home:** redesign HomePage selectors into grouped sections ([#566](https://github.com/The-Vibe-Company/companion/issues/566)) ([6c5d255](https://github.com/The-Vibe-Company/companion/commit/6c5d255cfc860f2cb4c8c66357afec34ea3b2f3d))
* **integrations:** add linear setup, issue search, and startup context ([#326](https://github.com/The-Vibe-Company/companion/issues/326)) ([4612288](https://github.com/The-Vibe-Company/companion/commit/461228845965c45236c0e492f6bef50b71e80a24))
* **integrations:** add Tailscale Funnel integration for one-click HTTPS ([#482](https://github.com/The-Vibe-Company/companion/issues/482)) ([a79f1fd](https://github.com/The-Vibe-Company/companion/commit/a79f1fd4f45dad176a2f718029e4c6625cdd7f02))
* **integrations:** associate Linear ticket with session in TaskPanel ([#333](https://github.com/The-Vibe-Company/companion/issues/333)) ([943bf36](https://github.com/The-Vibe-Company/companion/commit/943bf36cd3f8fbdfc3f73fa48e7d9cd76fd12ea4))
* **integrations:** attach Linear project to git repo and show recent issues on homepage ([#331](https://github.com/The-Vibe-Company/companion/issues/331)) ([54239d7](https://github.com/The-Vibe-Company/companion/commit/54239d76f12cc7fea06f76ecd4957b8c06a50f05))
* **integrations:** auto-transition Linear issue to In Progress on session launch ([#332](https://github.com/The-Vibe-Company/companion/issues/332)) ([1df0c8c](https://github.com/The-Vibe-Company/companion/commit/1df0c8cb1d9c82f2756047af661611640de42836))
* **landing:** add marketing landing page for thecompanion.sh ([#128](https://github.com/The-Vibe-Company/companion/issues/128)) ([170b89c](https://github.com/The-Vibe-Company/companion/commit/170b89c72012dfb0ba68239a7665634d65275aa3))
* **linear:** add guided Linear Agent setup wizard ([#522](https://github.com/The-Vibe-Company/companion/issues/522)) ([0bf218d](https://github.com/The-Vibe-Company/companion/commit/0bf218de9fd078c5fc190224b0f620392fe71759))
* **linear:** auto-create recommended branch when starting session with Linear issue ([#329](https://github.com/The-Vibe-Company/companion/issues/329)) ([51972b7](https://github.com/The-Vibe-Company/companion/commit/51972b78b32f6a7b2701016b55bf0675a4e13bc3))
* **linear:** inject Linear context into CLI system prompt ([#497](https://github.com/The-Vibe-Company/companion/issues/497)) ([db0ae68](https://github.com/The-Vibe-Company/companion/commit/db0ae6843da948273844acb2f7f9adafa05a42a3))
* **linear:** support multiple Linear connections with API key injection ([#496](https://github.com/The-Vibe-Company/companion/issues/496)) ([3c76a4b](https://github.com/The-Vibe-Company/companion/commit/3c76a4b8331f1519be1abb34476e53186dd57b48))
* Menu esthétique ergonomie ([#474](https://github.com/The-Vibe-Company/companion/issues/474)) ([033a854](https://github.com/The-Vibe-Company/companion/commit/033a8547d18bee4fd12b71fadb9322a1f445ef9c))
* **multi-agent:** enable codex by default and improve subagent UI ([#444](https://github.com/The-Vibe-Company/companion/issues/444)) ([973ca5f](https://github.com/The-Vibe-Company/companion/commit/973ca5facc9f9c1b36b3b48f0d7183c8fa54da47))
* OpenRouter-based session auto-naming + settings page ([#168](https://github.com/The-Vibe-Company/companion/issues/168)) ([a86b1e7](https://github.com/The-Vibe-Company/companion/commit/a86b1e711ff1c38985bb3d622c6ec372a266637e))
* **platform:** add Companion Cloud managed platform foundation ([#401](https://github.com/The-Vibe-Company/companion/issues/401)) ([cdd6a0c](https://github.com/The-Vibe-Company/companion/commit/cdd6a0c1df616ffd16439339b0be745c812ad16a))
* **platform:** add hetzner provider and instance scaling ([#525](https://github.com/The-Vibe-Company/companion/issues/525)) ([4618efa](https://github.com/The-Vibe-Company/companion/commit/4618efad9fe4cf4dae634773784fe76460aa639a))
* **platform:** non-blocking instance creation with SSE streaming ([#518](https://github.com/The-Vibe-Company/companion/issues/518)) ([5972d60](https://github.com/The-Vibe-Company/companion/commit/5972d60954e1f34b010811e2d47caafa02557d84))
* **plugins:** add event-driven plugin runtime with frontend integration ([#251](https://github.com/The-Vibe-Company/companion/issues/251)) ([fdc7418](https://github.com/The-Vibe-Company/companion/commit/fdc7418b7e0a0e17e31e0dbeaf45a7c0fad810cc))
* **prompts:** add global prompt library with @ insertion ([#319](https://github.com/The-Vibe-Company/companion/issues/319)) ([10b97b4](https://github.com/The-Vibe-Company/companion/commit/10b97b450c26e57ee0a2a5c96f42bc2c27cbb0c7))
* protocol conformance fixes and improved E2E tests ([#14](https://github.com/The-Vibe-Company/companion/issues/14)) ([51b13b9](https://github.com/The-Vibe-Company/companion/commit/51b13b9d647de6c92881b1abb61161f39152e0ef))
* Redesign README as a landing page with API-first documentation ([#7](https://github.com/The-Vibe-Company/companion/issues/7)) ([a59e1b4](https://github.com/The-Vibe-Company/companion/commit/a59e1b4604baf87faa32af7d62e4846afae49dbe))
* **routing:** add session ID to URL hash for deep-linking ([#289](https://github.com/The-Vibe-Company/companion/issues/289)) ([ddd15ac](https://github.com/The-Vibe-Company/companion/commit/ddd15ac194390eb7b7bf4d7ff0850d71b2ff498a))
* **sandbox:** add init script testing and remove Dockerfile support ([#520](https://github.com/The-Vibe-Company/companion/issues/520)) ([39dc238](https://github.com/The-Vibe-Company/companion/commit/39dc238da6a4922e39bce5f1c71064f37c1c5a08))
* **sandbox:** enable sandbox system for Codex backend ([#521](https://github.com/The-Vibe-Company/companion/issues/521)) ([ea856b1](https://github.com/The-Vibe-Company/companion/commit/ea856b1668e4132e2aacbcf30e3ef43b61011f61))
* **sandbox:** separate sandbox from environment management ([#516](https://github.com/The-Vibe-Company/companion/issues/516)) ([d38dcc3](https://github.com/The-Vibe-Company/companion/commit/d38dcc34623048fdf881584691f9dabfad025d0d))
* **server:** add always-on session recorder with line-based rotation ([#262](https://github.com/The-Vibe-Company/companion/issues/262)) ([369df07](https://github.com/The-Vibe-Company/companion/commit/369df07642f74f7abb523ed0323912f4f6b3d989))
* **server:** add log file persistence with automatic rotation ([#554](https://github.com/The-Vibe-Company/companion/issues/554)) ([52d1cc0](https://github.com/The-Vibe-Company/companion/commit/52d1cc036561e6a9b4c9044f6391293c2c43b0c4))
* **server:** add runtime observability and reliability metrics ([#550](https://github.com/The-Vibe-Company/companion/issues/550)) ([4fdadd3](https://github.com/The-Vibe-Company/companion/commit/4fdadd3013503a882482c0c16e7f82008201cf0b))
* **server:** allow configuring session storage directory via COMPANION_SESSION_DIR ([#266](https://github.com/The-Vibe-Company/companion/issues/266)) ([3a63bc9](https://github.com/The-Vibe-Company/companion/commit/3a63bc915a16844aa2fbf33f08b60587efb9ea4a))
* **server:** formalize session state machine and transitions ([#541](https://github.com/The-Vibe-Company/companion/issues/541)) ([0cc85c1](https://github.com/The-Vibe-Company/companion/commit/0cc85c1703220d949ce0ca6f8f56d876ed59387d))
* **server:** implement typed internal event bus ([#536](https://github.com/The-Vibe-Company/companion/issues/536)) ([d8fa90b](https://github.com/The-Vibe-Company/companion/commit/d8fa90b7a38892267f1676187dece78ee272d308))
* **session-ui:** redesign tabs, terminal persistence and composer ([#306](https://github.com/The-Vibe-Company/companion/issues/306)) ([4a7fe9f](https://github.com/The-Vibe-Company/companion/commit/4a7fe9f4bdeef0dd41bb24d16dd530ed8c6e1939))
* **session:** add VS Code editor pane beside shell ([#354](https://github.com/The-Vibe-Company/companion/issues/354)) ([ab10a8d](https://github.com/The-Vibe-Company/companion/commit/ab10a8d09f200ba38a3ee3138505a868b94ace25))
* **settings:** add application update controls to settings ([#234](https://github.com/The-Vibe-Company/companion/issues/234)) ([17760af](https://github.com/The-Vibe-Company/companion/commit/17760afb3cade5e325b7771cabbe0f78034512e5))
* **settings:** add public URL config + guided Linear webhook setup ([#478](https://github.com/The-Vibe-Company/companion/issues/478)) ([18f08d3](https://github.com/The-Vibe-Company/companion/commit/18f08d35ea412c5a81f0918197ea23a90f485a97))
* **sidebar:** add external links to docs, GitHub, and website ([#468](https://github.com/The-Vibe-Company/companion/issues/468)) ([6fe561e](https://github.com/The-Vibe-Company/companion/commit/6fe561e83fbdd90359bee7bf76587256b35d0704))
* **sidebar:** group sound and alerts under notification ([#203](https://github.com/The-Vibe-Company/companion/issues/203)) ([0077e75](https://github.com/The-Vibe-Company/companion/commit/0077e75208e7505a53db8a829a9480a77b8c3916))
* **sidebar:** redesign footer nav from grid to vertical list ([#470](https://github.com/The-Vibe-Company/companion/issues/470)) ([8fdd9f6](https://github.com/The-Vibe-Company/companion/commit/8fdd9f6b1b91e5cb311abfd46ee122358c2cd553))
* **sidebar:** redesign left sidebar navigation and sessions list ([#365](https://github.com/The-Vibe-Company/companion/issues/365)) ([000a748](https://github.com/The-Vibe-Company/companion/commit/000a7483c4fe7ad1df9dc8b1fa98ff0740c1c303))
* **sidebar:** redesign session items with status-first layout ([#368](https://github.com/The-Vibe-Company/companion/issues/368)) ([7287cfc](https://github.com/The-Vibe-Company/companion/commit/7287cfcb54cadbc35f1dff2ea7f0e42042b89124))
* simplified claude() API, unified endpoints, and landing page README ([#12](https://github.com/The-Vibe-Company/companion/issues/12)) ([aa2e535](https://github.com/The-Vibe-Company/companion/commit/aa2e535fe0a83b726ff2a2c08359e55973a9136b))
* **skills:** add new skills for design enhancement and adaptation ([a1643c4](https://github.com/The-Vibe-Company/companion/commit/a1643c4d4713168375c4dc4360be91d3903766ad))
* **telemetry:** add posthog analytics, opt-out controls, and CI env wiring ([#238](https://github.com/The-Vibe-Company/companion/issues/238)) ([743aeab](https://github.com/The-Vibe-Company/companion/commit/743aeab86aa5b9141c86f605bbd3572694c80113))
* **terminal:** add quick session terminal tabs for host and docker ([#299](https://github.com/The-Vibe-Company/companion/issues/299)) ([e4dfc51](https://github.com/The-Vibe-Company/companion/commit/e4dfc5141c54a898b0a5d4583ef3733b23a7d25d))
* The Vibe Companion complete web UI rewrite + npm package ([#23](https://github.com/The-Vibe-Company/companion/issues/23)) ([0bdc77a](https://github.com/The-Vibe-Company/companion/commit/0bdc77a81b21cd9d08ba29ea48844e73df3a1852))
* trigger release for statusline capture ([#19](https://github.com/The-Vibe-Company/companion/issues/19)) ([cedc9df](https://github.com/The-Vibe-Company/companion/commit/cedc9dfb7445344bdb43a1a756f1d2e538e08c76))
* **ui:** add compacting context indicator in message feed ([#462](https://github.com/The-Vibe-Company/companion/issues/462)) ([9bfab3c](https://github.com/The-Vibe-Company/companion/commit/9bfab3c8786d0273da0bb247c3f6bcd71028608c))
* **ui:** add full-screen session launch overlay ([#287](https://github.com/The-Vibe-Company/companion/issues/287)) ([0f31196](https://github.com/The-Vibe-Company/companion/commit/0f3119629de91271a0f3d92da2124f5028fe543b))
* **ui:** enhanced tool rendering, tool_progress, and Codex session details ([#264](https://github.com/The-Vibe-Company/companion/issues/264)) ([a12963c](https://github.com/The-Vibe-Company/companion/commit/a12963cd014643fdd6785b03ad9e57016c1f7219))
* **ui:** make right sidebar modular with inline configuration ([#345](https://github.com/The-Vibe-Company/companion/issues/345)) ([a9a7905](https://github.com/The-Vibe-Company/companion/commit/a9a7905374e2dcf0c173b3fa9f04a7f209f75a6f))
* **ui:** show session name in top bar ([#228](https://github.com/The-Vibe-Company/companion/issues/228)) ([a9dc926](https://github.com/The-Vibe-Company/companion/commit/a9dc926d761c2dbbef741a2e7b05ecba29bd29b8))
* **update:** add Docker image update dialog after app update ([#526](https://github.com/The-Vibe-Company/companion/issues/526)) ([7b18479](https://github.com/The-Vibe-Company/companion/commit/7b184796a2b33113fa0fe159e1a96e6de36673f0))
* **web:** adaptive server-side PR polling with WebSocket push ([#178](https://github.com/The-Vibe-Company/companion/issues/178)) ([57939e4](https://github.com/The-Vibe-Company/companion/commit/57939e4030a4b0e5a7dae39d93c34944e3bdff0f))
* **web:** add @ mention prompt support to home page input ([#419](https://github.com/The-Vibe-Company/companion/issues/419)) ([94dbb4e](https://github.com/The-Vibe-Company/companion/commit/94dbb4e4d44317aa823125678b6210f5c6adee96))
* **web:** add auth, PWA, process panel, editor/files, page redesigns, and theme polish ([#396](https://github.com/The-Vibe-Company/companion/issues/396)) ([cb2f101](https://github.com/The-Vibe-Company/companion/commit/cb2f101d7c2764fbaa0d582ed1022763706c9283))
* **web:** add browser web notifications ([#191](https://github.com/The-Vibe-Company/companion/issues/191)) ([092c59a](https://github.com/The-Vibe-Company/companion/commit/092c59aff620aa2b2eac51903c01ad7cb0c4bc8e))
* **web:** add CLAUDE.md editor button in TopBar ([#170](https://github.com/The-Vibe-Company/companion/issues/170)) ([f553b9b](https://github.com/The-Vibe-Company/companion/commit/f553b9b86842f0b47c0bf24b08903e0352b7b078))
* **web:** add Clawd-inspired pixel art logo and favicon ([#70](https://github.com/The-Vibe-Company/companion/issues/70)) ([b3994ef](https://github.com/The-Vibe-Company/companion/commit/b3994eff2eac62c3cf8f40a8c31b720c910a7601))
* **web:** add component playground and ExitPlanMode display ([#36](https://github.com/The-Vibe-Company/companion/issues/36)) ([e958be7](https://github.com/The-Vibe-Company/companion/commit/e958be780f1b6e1a8f65daedbf968cdf6ef47798))
* **web:** add create Linear issue button in context section ([#421](https://github.com/The-Vibe-Company/companion/issues/421)) ([22e658c](https://github.com/The-Vibe-Company/companion/commit/22e658c1c0c533a058887d12ebefbbee68e10d3c))
* **web:** add Docker Builder page and refactor Environment UI ([#454](https://github.com/The-Vibe-Company/companion/issues/454)) ([c97dc9e](https://github.com/The-Vibe-Company/companion/commit/c97dc9e52a49528b5e7a64bbf518c33f630d2853))
* **web:** add embedded code editor with file tree, changed files tracking, and diff view ([#81](https://github.com/The-Vibe-Company/companion/issues/81)) ([3ed0957](https://github.com/The-Vibe-Company/companion/commit/3ed095790c73edeef911ab4c73d74f1998100c5c))
* **web:** add embedded terminal in sidebar ([#175](https://github.com/The-Vibe-Company/companion/issues/175)) ([e711c5d](https://github.com/The-Vibe-Company/companion/commit/e711c5d5ef40edfa9c265642383a4c526b9b3ece))
* **web:** add git worktree support for isolated multi-branch sessions ([#64](https://github.com/The-Vibe-Company/companion/issues/64)) ([fee39d6](https://github.com/The-Vibe-Company/companion/commit/fee39d62986cd99700ba78c84a1f586331955ff8))
* **web:** add GitHub PR status to TaskPanel sidebar ([#166](https://github.com/The-Vibe-Company/companion/issues/166)) ([6ace3b2](https://github.com/The-Vibe-Company/companion/commit/6ace3b2944ec9e9082a11a45fe0798f0f5f41e55))
* **web:** add missing message-flow components to Playground ([#156](https://github.com/The-Vibe-Company/companion/issues/156)) ([ef6c27d](https://github.com/The-Vibe-Company/companion/commit/ef6c27dfa950c11b09394c74c4452c0b02aed8fb))
* **web:** add notification sound on task completion ([#99](https://github.com/The-Vibe-Company/companion/issues/99)) ([337c735](https://github.com/The-Vibe-Company/companion/commit/337c735e8267f076ada4b9ef01632d37376ec2d0))
* **web:** add OpenAI Codex CLI backend integration ([#100](https://github.com/The-Vibe-Company/companion/issues/100)) ([54e3c1a](https://github.com/The-Vibe-Company/companion/commit/54e3c1a2b359719d7983fa9ee857507e1446f505))
* **web:** add per-session usage limits with OAuth refresh and Codex support ([24ebd32](https://github.com/The-Vibe-Company/companion/commit/24ebd32f5ec617290b6b93e8bc76972a3b80d6a9))
* **web:** add permission suggestions and pending permission indicators ([10422c1](https://github.com/The-Vibe-Company/companion/commit/10422c1464b6ad4bc45eb90e6cd9ebbc0ebeac92))
* **web:** add prerelease update channel and preview CI pipeline ([#451](https://github.com/The-Vibe-Company/companion/issues/451)) ([6799c6f](https://github.com/The-Vibe-Company/companion/commit/6799c6f46124ff2da61d7612f344fbd23da9ec69))
* **web:** add PWA support for mobile home screen install ([#116](https://github.com/The-Vibe-Company/companion/issues/116)) ([85e605f](https://github.com/The-Vibe-Company/companion/commit/85e605fd758ee952e0d5b1dbc6f7065b514844a7))
* **web:** add update-available banner with auto-update for service mode ([#158](https://github.com/The-Vibe-Company/companion/issues/158)) ([727bd7f](https://github.com/The-Vibe-Company/companion/commit/727bd7fbd16557fd63ce41632592c1485e69713c))
* **web:** add usage limits display in session panel ([#97](https://github.com/The-Vibe-Company/companion/issues/97)) ([d29f489](https://github.com/The-Vibe-Company/companion/commit/d29f489ed9951d36ff45ec240410ffd8ffdf05eb))
* **web:** archive sessions instead of deleting them ([#56](https://github.com/The-Vibe-Company/companion/issues/56)) ([489d608](https://github.com/The-Vibe-Company/companion/commit/489d6087fc99b9131386547edaf3bd303a114090))
* **web:** enlarge homepage logo as hero element ([#71](https://github.com/The-Vibe-Company/companion/issues/71)) ([18ead74](https://github.com/The-Vibe-Company/companion/commit/18ead7436d3ebbe9d766754ddb17aa504c63703f))
* **web:** git fetch on branch picker open ([#72](https://github.com/The-Vibe-Company/companion/issues/72)) ([f110405](https://github.com/The-Vibe-Company/companion/commit/f110405edbd0f00454edd65ed72197daf0293182))
* **web:** git info display, folder dropdown fix, dev workflow ([#43](https://github.com/The-Vibe-Company/companion/issues/43)) ([1fe2069](https://github.com/The-Vibe-Company/companion/commit/1fe2069a7db17b410e383f883c934ee1662c2171))
* **web:** git worktree support with branch picker and git pull ([#65](https://github.com/The-Vibe-Company/companion/issues/65)) ([4d0c9c8](https://github.com/The-Vibe-Company/companion/commit/4d0c9c83f4fe13be863313d6c945ce0b671a7f8a))
* **web:** group sidebar sessions by project directory ([#117](https://github.com/The-Vibe-Company/companion/issues/117)) ([deceb59](https://github.com/The-Vibe-Company/companion/commit/deceb599975f53141e9c0bd6c7675437f96978b8))
* **web:** implement AI validation mode for permission requests ([#420](https://github.com/The-Vibe-Company/companion/issues/420)) ([3436175](https://github.com/The-Vibe-Company/companion/commit/3436175dfb66810584ef168ad943f0e47086623d))
* **web:** improve streaming reliability and session branching controls ([#381](https://github.com/The-Vibe-Company/companion/issues/381)) ([200ab34](https://github.com/The-Vibe-Company/companion/commit/200ab34f42969e09c1a1e9bbb0ba6df44b791a6e))
* **web:** increase recorder max lines from 100k to 1M ([#426](https://github.com/The-Vibe-Company/companion/issues/426)) ([cf7a70b](https://github.com/The-Vibe-Company/companion/commit/cf7a70bf107722c48c784d8ca829196171ef27e3))
* **web:** make AI validation configurable per session ([#428](https://github.com/The-Vibe-Company/companion/issues/428)) ([bfec31a](https://github.com/The-Vibe-Company/companion/commit/bfec31a29e15441e1e3c251752d4570b6950692f))
* **web:** make saved prompts targetable by project scope or global ([#448](https://github.com/The-Vibe-Company/companion/issues/448)) ([805eb73](https://github.com/The-Vibe-Company/companion/commit/805eb73c7f3138a6feb5ad33a485dc60d9364a0a))
* **web:** move git fetch/checkout/pull inside Docker container ([#422](https://github.com/The-Vibe-Company/companion/issues/422)) ([02b22fa](https://github.com/The-Vibe-Company/companion/commit/02b22fa57dab59d95bf3a812c6800a1cdd121975))
* **web:** move git fetch/checkout/pull inside Docker container ([#424](https://github.com/The-Vibe-Company/companion/issues/424)) ([8559dcf](https://github.com/The-Vibe-Company/companion/commit/8559dcf49a23d1969b17907f33c4ffcf91205f63))
* **web:** named environment profiles (~/.companion/envs/) ([#50](https://github.com/The-Vibe-Company/companion/issues/50)) ([eaa1a49](https://github.com/The-Vibe-Company/companion/commit/eaa1a497f3be61f2f71f9467e93fa2b65be19095))
* **web:** persist sessions to disk for dev mode resilience ([#45](https://github.com/The-Vibe-Company/companion/issues/45)) ([c943d00](https://github.com/The-Vibe-Company/companion/commit/c943d0047b728854f059e26facde950e08cdfe0c))
* **web:** prompt to transition Linear issue status on session archive ([#441](https://github.com/The-Vibe-Company/companion/issues/441)) ([e8ed5bd](https://github.com/The-Vibe-Company/companion/commit/e8ed5bd4a3b30f20dcd7e10d64f834752bed8b37))
* **web:** redesign session list with avatars, auto-reconnect, and git info ([#111](https://github.com/The-Vibe-Company/companion/issues/111)) ([8a7284b](https://github.com/The-Vibe-Company/companion/commit/8a7284b3c08dc301a879924aea133945697b037a))
* **web:** replace CodeMirror editor with unified diff viewer ([#160](https://github.com/The-Vibe-Company/companion/issues/160)) ([f9b6869](https://github.com/The-Vibe-Company/companion/commit/f9b686902011ffd194a118cc1cb022bac71eaa3b))
* **web:** replace folder picker dropdown with fixed-size modal ([#76](https://github.com/The-Vibe-Company/companion/issues/76)) ([979e395](https://github.com/The-Vibe-Company/companion/commit/979e395b530cdb21e6a073ba60e33ea8ac497e2a))
* **web:** replace OpenRouter by Anthropic for AI features ([#439](https://github.com/The-Vibe-Company/companion/issues/439)) ([40d794c](https://github.com/The-Vibe-Company/companion/commit/40d794c24f90cd31628a362c960ad135877326e9))
* **web:** session rename persistence + auto-generated titles ([#79](https://github.com/The-Vibe-Company/companion/issues/79)) ([e1dc58c](https://github.com/The-Vibe-Company/companion/commit/e1dc58ce8ab9a619d36f2261cce89b90cfdb70d6))
* **web:** warn when branch is behind remote before session creation ([#127](https://github.com/The-Vibe-Company/companion/issues/127)) ([ef89d5c](https://github.com/The-Vibe-Company/companion/commit/ef89d5c208ca5da006aaa88b78dbd647186fb0df))


### Bug Fixes

* add web/dist to gitignore ([#2](https://github.com/The-Vibe-Company/companion/issues/2)) ([b9ac264](https://github.com/The-Vibe-Company/companion/commit/b9ac264fbb99415517636517e8f503d40fe3253d))
* add Windows compatibility for binary resolution and process spawning ([#510](https://github.com/The-Vibe-Company/companion/issues/510)) ([79573af](https://github.com/The-Vibe-Company/companion/commit/79573af1243a74586f56b1cc5fd4558f76c2c69e))
* **agents:** add resilient webhook copy URL behavior ([#400](https://github.com/The-Vibe-Company/companion/issues/400)) ([07bbf9b](https://github.com/The-Vibe-Company/companion/commit/07bbf9b8e63ec9e20f0bb4ac52fd6d0d18614f71))
* **agents:** make webhook secret field editable for Linear/GitHub ([#485](https://github.com/The-Vibe-Company/companion/issues/485)) ([b3460db](https://github.com/The-Vibe-Company/companion/commit/b3460db75b5bec4ea116f41ea83e710c79566751))
* **agents:** replace emoji icons with SVG icon system ([#406](https://github.com/The-Vibe-Company/companion/issues/406)) ([d2ed31b](https://github.com/The-Vibe-Company/companion/commit/d2ed31b477e07d7f8d17e2a19c01599b45e05f69))
* always update statusLine settings on agent spawn ([#21](https://github.com/The-Vibe-Company/companion/issues/21)) ([71c343c](https://github.com/The-Vibe-Company/companion/commit/71c343cfd29fff3204ad0cc2986ff000d1be5adc))
* auto-accept workspace trust prompt and handle idle in ask() ([#16](https://github.com/The-Vibe-Company/companion/issues/16)) ([ded31b4](https://github.com/The-Vibe-Company/companion/commit/ded31b4cf9900f7ed8c3ff373ef16ae8f1e8a886))
* checkout selected branch when worktree mode is off ([#68](https://github.com/The-Vibe-Company/companion/issues/68)) ([500f3b1](https://github.com/The-Vibe-Company/companion/commit/500f3b112c5ccc646c7965344b5774efe1338377))
* **ci:** only tag Docker image as :latest on version tags ([63ca679](https://github.com/The-Vibe-Company/companion/commit/63ca67934ab6d4a9024f5aa6031b4e059baeca79))
* **ci:** rewrite coverage gate to enforce 80% on new/changed files ([#399](https://github.com/The-Vibe-Company/companion/issues/399)) ([e257897](https://github.com/The-Vibe-Company/companion/commit/e257897674024a5cad12f3468c73a7e2f9d7c799))
* **ci:** use bun run test instead of bun test in preview workflow ([#452](https://github.com/The-Vibe-Company/companion/issues/452)) ([f2e2f10](https://github.com/The-Vibe-Company/companion/commit/f2e2f10b7f74c9fb3126c9c9d2be1c74b43a3bf9))
* **ci:** use patch-core bump for preview npm versions (THE-216) ([#456](https://github.com/The-Vibe-Company/companion/issues/456)) ([c3c1115](https://github.com/The-Vibe-Company/companion/commit/c3c11156b33e2a5549293365d32107ccf93c8d51))
* **cli-launcher:** bypass shebang to use correct Node for Codex ([#223](https://github.com/The-Vibe-Company/companion/issues/223)) ([9fe1583](https://github.com/The-Vibe-Company/companion/commit/9fe158358880789ec80ea5bd5daf738a261089dc))
* **cli-launcher:** pass enriched PATH to spawned CLI/Codex processes ([#221](https://github.com/The-Vibe-Company/companion/issues/221)) ([661e8b4](https://github.com/The-Vibe-Company/companion/commit/661e8b45d9909b9e59b0ecb396a4fb7a143f2816))
* **cli:** auto-update restarts service reliably via explicit systemctl/launchctl ([#208](https://github.com/The-Vibe-Company/companion/issues/208)) ([33fa67e](https://github.com/The-Vibe-Company/companion/commit/33fa67ebd75609b9a7b8700ce67b1dd949663b06))
* **cli:** expose stop/restart in help and add test ([#188](https://github.com/The-Vibe-Company/companion/issues/188)) ([c307525](https://github.com/The-Vibe-Company/companion/commit/c30752545f2137fd7c03525d5bb7f5f8851271d4))
* **cli:** fix Linux systemd service management (start, auto-restart) ([#213](https://github.com/The-Vibe-Company/companion/issues/213)) ([fc1dd65](https://github.com/The-Vibe-Company/companion/commit/fc1dd65a9fd32958d47499af1b35992a0c10fe8e))
* **cli:** refresh systemd unit file on start/restart to prevent restart loops ([#215](https://github.com/The-Vibe-Company/companion/issues/215)) ([35f80d9](https://github.com/The-Vibe-Company/companion/commit/35f80d963b1f0f0feccf7215a9bd4711b4520a12))
* **cli:** resolve binaries via user shell PATH when running as service ([#216](https://github.com/The-Vibe-Company/companion/issues/216)) ([47e4967](https://github.com/The-Vibe-Company/companion/commit/47e4967215a5bfd84c8afc2a86ce42151c73d187))
* **codex:** auto-relaunch session when transport drops with browsers connected ([#484](https://github.com/The-Vibe-Company/companion/issues/484)) ([c0ec63b](https://github.com/The-Vibe-Company/companion/commit/c0ec63be8e9e1814e33eef2fc9b58da1b09e06b7))
* **codex:** fall back to thread/start when thread/resume fails on session restart ([#524](https://github.com/The-Vibe-Company/companion/issues/524)) ([36e4179](https://github.com/The-Vibe-Company/companion/commit/36e41794e8aef968786021a03e688802710c5e51))
* **codex:** fix 3 critical bugs in Codex backend integration ([#147](https://github.com/The-Vibe-Company/companion/issues/147)) ([0ec92db](https://github.com/The-Vibe-Company/companion/commit/0ec92db909c7be42f94cc21d2890c9c123702dd7))
* **codex:** handle init failure gracefully and isolate per-session CODEX_HOME ([#210](https://github.com/The-Vibe-Company/companion/issues/210)) ([f4efcea](https://github.com/The-Vibe-Company/companion/commit/f4efceace6c260de92df728335678b7bded3e144))
* **codex:** handle WS reconnection and idle kill for Codex sessions ([#530](https://github.com/The-Vibe-Company/companion/issues/530)) ([f26a6b8](https://github.com/The-Vibe-Company/companion/commit/f26a6b809d4671ec1dd2716e312a007ec0da83cd))
* **codex:** harden connection resilience and error recovery ([#569](https://github.com/The-Vibe-Company/companion/issues/569)) ([b71281e](https://github.com/The-Vibe-Company/companion/commit/b71281e4ded9bc62be52c57b4bc8497a92fc10cc))
* **codex:** harden reconnect message delivery and ws port allocation ([#557](https://github.com/The-Vibe-Company/companion/issues/557)) ([de9d3f5](https://github.com/The-Vibe-Company/companion/commit/de9d3f5f4a3a17f02cd8eb3d6969d706de50933c))
* **codex:** increase WS timeouts and auto-relaunch on RPC timeout ([#514](https://github.com/The-Vibe-Company/companion/issues/514)) ([2fcccf3](https://github.com/The-Vibe-Company/companion/commit/2fcccf39d72a59bc674b41e7d912297c3afce4eb))
* **codex:** normalize rate-limit reset timestamps ([#386](https://github.com/The-Vibe-Company/companion/issues/386)) ([f361696](https://github.com/The-Vibe-Company/companion/commit/f3616960e48dcddccc48c956621c819568157e49))
* **codex:** preserve parent id in task tool-use backfill ([#447](https://github.com/The-Vibe-Company/companion/issues/447)) ([a208ee4](https://github.com/The-Vibe-Company/companion/commit/a208ee42e09209866be39940c6fb2d480d9ecc5a))
* **codex:** prevent double disconnect callback and increase reconnect retries ([#567](https://github.com/The-Vibe-Company/companion/issues/567)) ([1dbc219](https://github.com/The-Vibe-Company/companion/commit/1dbc219a66f9ec85398c9efcaf5bc7b448bc4942))
* **codex:** resolve four stability issues breaking Codex sessions ([#562](https://github.com/The-Vibe-Company/companion/issues/562)) ([a978ab1](https://github.com/The-Vibe-Company/companion/commit/a978ab11269a01ef45d70204729aac526c212c6e))
* **codex:** resolve WebSocket reconnect and message sync issues ([#564](https://github.com/The-Vibe-Company/companion/issues/564)) ([f1e0041](https://github.com/The-Vibe-Company/companion/commit/f1e0041fea0502c8679f320ab0d8adb186c8c35e))
* **codex:** use container cwd for docker runtime context ([#313](https://github.com/The-Vibe-Company/companion/issues/313)) ([ba6347b](https://github.com/The-Vibe-Company/companion/commit/ba6347ba90e93ba3e750b13b8687b7e428484725))
* **containers:** rewrite SSH git remotes to HTTPS inside containers ([6c867e3](https://github.com/The-Vibe-Company/companion/commit/6c867e36cc7b76a94c59e646ba37813b4aea651b))
* **containers:** switch Docker registry from ghcr.io to Docker Hub ([525687e](https://github.com/The-Vibe-Company/companion/commit/525687e3e6d4eae3ab1125599c62881ee0ce80ac))
* **docker:** propagate host git identity into containers ([#310](https://github.com/The-Vibe-Company/companion/issues/310)) ([81be828](https://github.com/The-Vibe-Company/companion/commit/81be828db84efb74772ef4cb89d4d83fc5b4e9f5))
* **docker:** remove legacy companion-dev image support ([#295](https://github.com/The-Vibe-Company/companion/issues/295)) ([fe8cc2a](https://github.com/The-Vibe-Company/companion/commit/fe8cc2a57390a5ccd5e2d18605995c043cfa26b4))
* **docs:** update mintlify docs.json schema ([265c89e](https://github.com/The-Vibe-Company/companion/commit/265c89eb3480974458dc7e0ad135a1fbb5b306b3))
* **editor:** replace vscode tab with codemirror behind settings ([#372](https://github.com/The-Vibe-Company/companion/issues/372)) ([52bc626](https://github.com/The-Vibe-Company/companion/commit/52bc626fdb1a27a06c2e13a2ef6aa59a4f0da9f9))
* **homepage:** restore linear issue branch auto-selection ([#342](https://github.com/The-Vibe-Company/companion/issues/342)) ([01936e4](https://github.com/The-Vibe-Company/companion/commit/01936e4de89bd925c71d13034c91c95560b5e517))
* **integrations:** refine linear settings flow and home card UX ([#328](https://github.com/The-Vibe-Company/companion/issues/328)) ([443b3ec](https://github.com/The-Vibe-Company/companion/commit/443b3ecef48565f13d27c0a913d4504d1d0ef66e))
* **landing:** focus messaging on codex, mcp, terminal and secure remote setup ([#237](https://github.com/The-Vibe-Company/companion/issues/237)) ([80759a7](https://github.com/The-Vibe-Company/companion/commit/80759a7ed3209d8aebf1e108d3e0c68d7bb8824f))
* **linear:** add server-side cache to prevent API rate limiting ([#352](https://github.com/The-Vibe-Company/companion/issues/352)) ([843b585](https://github.com/The-Vibe-Company/companion/commit/843b5857a3aefd5ee304fa05aa60fa09d8add1b9))
* **linear:** refresh OAuth configured state after saving credentials ([#495](https://github.com/The-Vibe-Company/companion/issues/495)) ([db5998a](https://github.com/The-Vibe-Company/companion/commit/db5998a2752f0188432d4c726dc8d1fbc8768cca))
* **linear:** show only active issues and prioritize backlog ([#346](https://github.com/The-Vibe-Company/companion/issues/346)) ([c2a6e1a](https://github.com/The-Vibe-Company/companion/commit/c2a6e1a0b8d22d032b516a186d5e23db906fdfc2))
* **linear:** thread connectionId through CreateIssueModal for multi-connection support ([#498](https://github.com/The-Vibe-Company/companion/issues/498)) ([ccb8881](https://github.com/The-Vibe-Company/companion/commit/ccb8881066bafe9664f7cf3822f528d840499df1))
* make service stop actually stop on macOS and refresh stale update checks ([#192](https://github.com/The-Vibe-Company/companion/issues/192)) ([f608f64](https://github.com/The-Vibe-Company/companion/commit/f608f64887bf78b2cca909aa20bd87e4a897ce94))
* prevent WebSocket connection cycling and output replay ([#494](https://github.com/The-Vibe-Company/companion/issues/494)) ([91e2a22](https://github.com/The-Vibe-Company/companion/commit/91e2a22c039973e63031ebc8dcbdd92323254d8a))
* **protocol:** surface backend protocol drift early ([#559](https://github.com/The-Vibe-Company/companion/issues/559)) ([dc43fb9](https://github.com/The-Vibe-Company/companion/commit/dc43fb9ad285dba8a1e13f1f56566d32690a5f96))
* remove vibe alias, update repo URLs to companion ([#30](https://github.com/The-Vibe-Company/companion/issues/30)) ([4f7b47c](https://github.com/The-Vibe-Company/companion/commit/4f7b47cba86c278e89fe81292fea9b8b3e75c035))
* **repo:** add tailored greptile code review rules ([#258](https://github.com/The-Vibe-Company/companion/issues/258)) ([2030e55](https://github.com/The-Vibe-Company/companion/commit/2030e553015800b757716393ada8fe2b1527f5bf))
* scope permission requests to their session tab ([#35](https://github.com/The-Vibe-Company/companion/issues/35)) ([ef9f41c](https://github.com/The-Vibe-Company/companion/commit/ef9f41c8589e382de1db719984931bc4e91aeb11))
* **server:** base new branches on origin/{defaultBranch} instead of stale local ref ([#334](https://github.com/The-Vibe-Company/companion/issues/334)) ([0a736f4](https://github.com/The-Vibe-Company/companion/commit/0a736f4f224db0a79aaca329a70f24f7b7e1b5e7))
* **server:** map container repo root to host path ([#348](https://github.com/The-Vibe-Company/companion/issues/348)) ([c29f967](https://github.com/The-Vibe-Company/companion/commit/c29f9671d4dcdda876a999906f0e6fd63da8bd27))
* **server:** prevent settings undefined overwrite crash ([#327](https://github.com/The-Vibe-Company/companion/issues/327)) ([9173ee2](https://github.com/The-Vibe-Company/companion/commit/9173ee2ed959a6333fb180d3e34f4deaa180c0d9))
* **server:** resolve branch from containerized session git state ([#340](https://github.com/The-Vibe-Company/companion/issues/340)) ([304092d](https://github.com/The-Vibe-Company/companion/commit/304092df1c2e3ce8eceaa3c2c39917beb94b2cdb))
* **server:** support usage limits on Linux and Docker ([#540](https://github.com/The-Vibe-Company/companion/issues/540)) ([70e5d4e](https://github.com/The-Vibe-Company/companion/commit/70e5d4e51ad699a45cae89c1288d7f6101889b17))
* **session:** fetch remote refs before worktree branch creation (THE-218) ([#460](https://github.com/The-Vibe-Company/companion/issues/460)) ([0050884](https://github.com/The-Vibe-Company/companion/commit/0050884dc07c3ec04a373be388e85f1ca28c2b97))
* **settings:** correct Anthropic model ID from claude-sonnet-4.6 to claude-sonnet-4-6 ([#503](https://github.com/The-Vibe-Company/companion/issues/503)) ([186aa77](https://github.com/The-Vibe-Company/companion/commit/186aa77c631a5d0c96ce96d41b7342e28b3b7024))
* **settings:** correct auto-renaming helper copy ([#230](https://github.com/The-Vibe-Company/companion/issues/230)) ([5da1586](https://github.com/The-Vibe-Company/companion/commit/5da15865508e6ae5bbcda45e149f64bc966b141c))
* **settings:** disable auto-deny dangerous tools by default ([#513](https://github.com/The-Vibe-Company/companion/issues/513)) ([4c9be30](https://github.com/The-Vibe-Company/companion/commit/4c9be30104dea84462daca03f52d079d697e2859))
* **settings:** open update overlay on update restart ([#356](https://github.com/The-Vibe-Company/companion/issues/356)) ([2c7989e](https://github.com/The-Vibe-Company/companion/commit/2c7989ee8242c95eebced7cc712a0191271f79e9))
* show pasted images in chat history ([#32](https://github.com/The-Vibe-Company/companion/issues/32)) ([46365be](https://github.com/The-Vibe-Company/companion/commit/46365be45ae8b325100ed296617455c105d4d52e))
* **sidebar:** nest notification toggles behind disclosure ([#207](https://github.com/The-Vibe-Company/companion/issues/207)) ([87e71b8](https://github.com/The-Vibe-Company/companion/commit/87e71b8f5bf3e47c96421bca315ac412934a7dc2))
* **sidebar:** prevent hover overlay and restore archived click ([#370](https://github.com/The-Vibe-Company/companion/issues/370)) ([56abbc1](https://github.com/The-Vibe-Company/companion/commit/56abbc1ca11b5ff34d0a2c1350740d697640b6d9))
* **sidebar:** separate scheduled runs from regular sessions ([#284](https://github.com/The-Vibe-Company/companion/issues/284)) ([cc0f042](https://github.com/The-Vibe-Company/companion/commit/cc0f042472363e40410728c550a7e6e2275ab80b))
* **tailscale:** add operator mode detection + DNS reachability checks ([#483](https://github.com/The-Vibe-Company/companion/issues/483)) ([d7a1460](https://github.com/The-Vibe-Company/companion/commit/d7a1460ac0864c7970970fcfcc0d8c7e1237eff2))
* **task-panel:** enable scrolling for long MCP sections ([#204](https://github.com/The-Vibe-Company/companion/issues/204)) ([b98abbb](https://github.com/The-Vibe-Company/companion/commit/b98abbbea4355c7e91d4dc322e53e638f4e4c542))
* **tests:** stabilize SessionEditorPane refresh assertion ([#466](https://github.com/The-Vibe-Company/companion/issues/466)) ([c244ed8](https://github.com/The-Vibe-Company/companion/commit/c244ed86b5144a8ab1b3729be208fe5ba6278b9f))
* **test:** stabilize system process expansion assertion ([c73da13](https://github.com/The-Vibe-Company/companion/commit/c73da13c8bbac783d5f5292e9ea31dc838dc63f3))
* **topbar:** hide context button on home page ([#317](https://github.com/The-Vibe-Company/companion/issues/317)) ([e5152e5](https://github.com/The-Vibe-Company/companion/commit/e5152e573ffc43ee5ad9aecc7bd76c937dd03d79))
* **topbar:** improve diff badge contrast in dark mode ([#359](https://github.com/The-Vibe-Company/companion/issues/359)) ([a995aa1](https://github.com/The-Vibe-Company/companion/commit/a995aa1568576905c6b6e9702b5b5f5cc3ca4527))
* **topbar:** sample active tab color from underlying surface ([#315](https://github.com/The-Vibe-Company/companion/issues/315)) ([ebce0ec](https://github.com/The-Vibe-Company/companion/commit/ebce0ec12b5280ac46a8b63b4511202801009fcc))
* track all commits in release-please, not just web/ ([#27](https://github.com/The-Vibe-Company/companion/issues/27)) ([d49f649](https://github.com/The-Vibe-Company/companion/commit/d49f64996d02807baf0482ce3c3607ae59f78638))
* **ui:** address review comments - stray 0 render, concurrent progress clearing ([#265](https://github.com/The-Vibe-Company/companion/issues/265)) ([6dfdee0](https://github.com/The-Vibe-Company/companion/commit/6dfdee0dbd25bc896e2c3ef37727021130da1808))
* **ui:** cap textarea height and add overflow scroll for long prompts ([#285](https://github.com/The-Vibe-Company/companion/issues/285)) ([2b26bc7](https://github.com/The-Vibe-Company/companion/commit/2b26bc7b4122d22d29c821d9e1db29cce7dfbc64))
* **ui:** dock session terminal inside workspace and prioritize docker target ([#302](https://github.com/The-Vibe-Company/companion/issues/302)) ([b3f0dd4](https://github.com/The-Vibe-Company/companion/commit/b3f0dd4196af53fd05fd8c432afdc40547a3f2c9))
* **ui:** hide Linear context bar when Linear is not configured ([#339](https://github.com/The-Vibe-Company/companion/issues/339)) ([cd4f55f](https://github.com/The-Vibe-Company/companion/commit/cd4f55f83d9ca166368680c6303c93c3b354f782))
* **ui:** improve thinking, tool results, and question prompts ([#321](https://github.com/The-Vibe-Company/companion/issues/321)) ([5c3dd7c](https://github.com/The-Vibe-Company/companion/commit/5c3dd7c501bc23b52c56fee6d5a3995545f8730b))
* **ui:** keep session action controls visible on mobile ([#247](https://github.com/The-Vibe-Company/companion/issues/247)) ([209ac9a](https://github.com/The-Vibe-Company/companion/commit/209ac9a3f2d5bd99e3e2dbe46dc9eb7b10e40082))
* **ui:** limit auto-approve notifications to one with dismiss button ([#504](https://github.com/The-Vibe-Company/companion/issues/504)) ([6fb15a0](https://github.com/The-Vibe-Company/companion/commit/6fb15a0ebe1790cef1368dc80af0a9eb0da6c7d1))
* **ui:** move terminal, settings, and environments to full pages ([#224](https://github.com/The-Vibe-Company/companion/issues/224)) ([be1de35](https://github.com/The-Vibe-Company/companion/commit/be1de35e816ac782d4ba5c948f0b00abf0641f75))
* **update:** add full-screen overlay with auto-refresh after update ([#349](https://github.com/The-Vibe-Company/companion/issues/349)) ([f988b14](https://github.com/The-Vibe-Company/companion/commit/f988b142ea5458cb6654211a24e7cd02d7ee02da))
* use correct secret name NPM_PUBLISH_TOKEN in publish workflow ([e296ab0](https://github.com/The-Vibe-Company/companion/commit/e296ab0fabd6345b1f21c7094ca1f8d6f6af79cb))
* use correct secret name NPM_PUBLISH_TOKEN in publish workflow ([#26](https://github.com/The-Vibe-Company/companion/issues/26)) ([61eed5a](https://github.com/The-Vibe-Company/companion/commit/61eed5addd6e332fac360d9ae8239f1b0f93868e))
* use random suffixes for worktree branch names ([#88](https://github.com/The-Vibe-Company/companion/issues/88)) ([0b79f9a](https://github.com/The-Vibe-Company/companion/commit/0b79f9af172595cb84810b5d4cd65e0ed9c8e23d))
* **web:** add auth header to UpdateOverlay server poll ([#410](https://github.com/The-Vibe-Company/companion/issues/410)) ([86e26cb](https://github.com/The-Vibe-Company/companion/commit/86e26cb0a3983b5c5c39aa3a60276bdedf17629a))
* **web:** always generate unique branch names for worktrees with forceNew ([#131](https://github.com/The-Vibe-Company/companion/issues/131)) ([cd62d4a](https://github.com/The-Vibe-Company/companion/commit/cd62d4ac8fae0b56cdef0ff850eab4a8c707f99b))
* **web:** broadcast session name update on manual rename ([#427](https://github.com/The-Vibe-Company/companion/issues/427)) ([e3479b8](https://github.com/The-Vibe-Company/companion/commit/e3479b8ca0018014f6bd3121246d047ee292125e))
* **web:** chat scroll and composer visibility in plan mode ([#55](https://github.com/The-Vibe-Company/companion/issues/55)) ([4cff10c](https://github.com/The-Vibe-Company/companion/commit/4cff10cde297b7142c088584b6dd83060902c526))
* **web:** compare file diffs against default branch ([#226](https://github.com/The-Vibe-Company/companion/issues/226)) ([b437d2c](https://github.com/The-Vibe-Company/companion/commit/b437d2c5705ee32cb4e7964dd1d33113d3470f9d))
* **web:** decouple Saved Prompts page from session cwd and add grouped view ([#450](https://github.com/The-Vibe-Company/companion/issues/450)) ([c87cd27](https://github.com/The-Vibe-Company/companion/commit/c87cd2799c341ec44e760721df6a2721f0a3c1d0))
* **web:** deduplicate messages on WebSocket reconnection ([#150](https://github.com/The-Vibe-Company/companion/issues/150)) ([a81bb3d](https://github.com/The-Vibe-Company/companion/commit/a81bb3d878957f1f18234a5f9194d1d8064f795c))
* **web:** default folder picker to home directory instead of server cwd ([#122](https://github.com/The-Vibe-Company/companion/issues/122)) ([7b8a4c7](https://github.com/The-Vibe-Company/companion/commit/7b8a4c71f32c68ffcc907269e88b3711c0d5af7a))
* **web:** enable codex web search when internet toggle is on ([#135](https://github.com/The-Vibe-Company/companion/issues/135)) ([8d9f0b0](https://github.com/The-Vibe-Company/companion/commit/8d9f0b002dcafcfc020862cb107777d75fc2580e))
* **web:** fetch and pull selected branch on session create ([#137](https://github.com/The-Vibe-Company/companion/issues/137)) ([9cdbbe1](https://github.com/The-Vibe-Company/companion/commit/9cdbbe1e151f024bd41f60e20c60e2f092ba7014))
* **web:** fix Codex approval policy and Composer mode labels ([#106](https://github.com/The-Vibe-Company/companion/issues/106)) ([fd5c2f1](https://github.com/The-Vibe-Company/companion/commit/fd5c2f15b144eb2ae9ec809fdb6ee19e797dc15a))
* **web:** fix Codex session reconnection Transport closed errors ([#431](https://github.com/The-Vibe-Company/companion/issues/431)) ([c559f79](https://github.com/The-Vibe-Company/companion/commit/c559f7910c4d18b83b343af99ef7c932e66cce66))
* **web:** fix plan display colors broken in light mode ([#417](https://github.com/The-Vibe-Company/companion/issues/417)) ([90f6e81](https://github.com/The-Vibe-Company/companion/commit/90f6e8182af098027610bc89481bb7c87c0038f3))
* **web:** fix session auto-rename and add blur-to-focus animation ([#86](https://github.com/The-Vibe-Company/companion/issues/86)) ([6d3c91f](https://github.com/The-Vibe-Company/companion/commit/6d3c91f73a65054e2c15727e90ca554af70eed28))
* **web:** fix WritableStream locked race condition in Codex adapter ([b43569d](https://github.com/The-Vibe-Company/companion/commit/b43569dbb3d154a303d60ec6bc2007b5a7bcedea))
* **web:** flush pending messages when attaching Codex adapter ([#433](https://github.com/The-Vibe-Company/companion/issues/433)) ([86a25ff](https://github.com/The-Vibe-Company/companion/commit/86a25ffde7ce7c8672367607352508bcc222b08a))
* **web:** handle Codex ExitPlanMode as dedicated permission request ([#430](https://github.com/The-Vibe-Company/companion/issues/430)) ([bde2d11](https://github.com/The-Vibe-Company/companion/commit/bde2d11b5234faa9f6889d78133ef3dc2ae182ad))
* **web:** improve light mode contrast ([#89](https://github.com/The-Vibe-Company/companion/issues/89)) ([7ac7886](https://github.com/The-Vibe-Company/companion/commit/7ac7886fc6305e3ec45698a1c7c91b72a91c7c44))
* **web:** improve responsive design across all components ([#85](https://github.com/The-Vibe-Company/companion/issues/85)) ([0750fbb](https://github.com/The-Vibe-Company/companion/commit/0750fbbbe456d79bc104fdbdaf8f08e8795a3b62))
* **web:** isolate worktree sessions with proper branch-tracking ([#74](https://github.com/The-Vibe-Company/companion/issues/74)) ([764d7a7](https://github.com/The-Vibe-Company/companion/commit/764d7a7f5391a686408a8542421f771da341d5db))
* **web:** polyfill localStorage for Node.js 22+ ([#149](https://github.com/The-Vibe-Company/companion/issues/149)) ([602c684](https://github.com/The-Vibe-Company/companion/commit/602c6841f03677ec3f419860469e39b791968de6))
* **web:** prevent Codex Docker sessions from becoming zombie/unreachable ([#449](https://github.com/The-Vibe-Company/companion/issues/449)) ([db947f5](https://github.com/The-Vibe-Company/companion/commit/db947f57989d676e1b40f44a7c7014cffb5fed19))
* **web:** prevent horizontal scroll on Android Chrome ([#443](https://github.com/The-Vibe-Company/companion/issues/443)) ([cc4743c](https://github.com/The-Vibe-Company/companion/commit/cc4743ce3112f0e523e7dd688a7ec8a008f73e57))
* **web:** prevent iOS auto-zoom on mobile input focus ([#102](https://github.com/The-Vibe-Company/companion/issues/102)) ([18ee23f](https://github.com/The-Vibe-Company/companion/commit/18ee23f6f1674fbcf5e1be25f8c4e23510bc12b5))
* **web:** prevent mobile keyboard layout shift and iOS zoom on branch selector ([#159](https://github.com/The-Vibe-Company/companion/issues/159)) ([4276afd](https://github.com/The-Vibe-Company/companion/commit/4276afd4390808d9d040555652c80bd1461c45b7))
* **web:** refresh git branch tracking after session start ([#195](https://github.com/The-Vibe-Company/companion/issues/195)) ([c3cb47b](https://github.com/The-Vibe-Company/companion/commit/c3cb47b56257b866b76abbb66709694cb26e0925))
* **web:** resolve [object Object] display for Codex file edit results ([#133](https://github.com/The-Vibe-Company/companion/issues/133)) ([9cc21a7](https://github.com/The-Vibe-Company/companion/commit/9cc21a78064cf07bb90174dd87bbfbd367516c90))
* **web:** resolve original repo root for worktree sessions in sidebar grouping ([#120](https://github.com/The-Vibe-Company/companion/issues/120)) ([8925ac9](https://github.com/The-Vibe-Company/companion/commit/8925ac9f540b3cd2520268539d21b0267b2dadb1))
* **web:** send full Linear ticket description in session prompt ([#435](https://github.com/The-Vibe-Company/companion/issues/435)) ([bd9745a](https://github.com/The-Vibe-Company/companion/commit/bd9745a81b43fccb843a32d9a842e6c04e7fb8b5))
* **web:** session reconnection with auto-relaunch and persist ([#49](https://github.com/The-Vibe-Company/companion/issues/49)) ([f58e542](https://github.com/The-Vibe-Company/companion/commit/f58e5428847a342069e6790fa7d70f190bc5f396))
* **web:** stable session ordering — sort by creation date only ([#173](https://github.com/The-Vibe-Company/companion/issues/173)) ([05c3a06](https://github.com/The-Vibe-Company/companion/commit/05c3a0652b823c5ca20b233be164a899f9920caf))
* **web:** unset CLAUDECODE env var to prevent CLI nesting guard rejec… ([#181](https://github.com/The-Vibe-Company/companion/issues/181)) ([75e264a](https://github.com/The-Vibe-Company/companion/commit/75e264a0be975dadbf3d56e64b990e0e07b12777))
* **web:** use --resume on CLI relaunch to restore conversation context ([#46](https://github.com/The-Vibe-Company/companion/issues/46)) ([3e2b5bd](https://github.com/The-Vibe-Company/companion/commit/3e2b5bdd39bd265ca5675784227a9f1b4f2a8aa3))
* **windows:** add platform guards and prefer where over which ([#512](https://github.com/The-Vibe-Company/companion/issues/512)) ([08464f5](https://github.com/The-Vibe-Company/companion/commit/08464f5e2b82153a4218ebbad10f4efdf3f0c81a))
* **ws:** add durable replay cursors and idempotent message handling ([#232](https://github.com/The-Vibe-Company/companion/issues/232)) ([fba76e7](https://github.com/The-Vibe-Company/companion/commit/fba76e730ea5398a2df9dbda2167c32f49c7668f))
* **ws:** address greptile reconnect race feedback ([#549](https://github.com/The-Vibe-Company/companion/issues/549)) ([ea76aab](https://github.com/The-Vibe-Company/companion/commit/ea76aabb8a848068f6cfba3a5993a12bbf980079))
* **ws:** address greptile reconnect race feedback ([#551](https://github.com/The-Vibe-Company/companion/issues/551)) ([d77d0ff](https://github.com/The-Vibe-Company/companion/commit/d77d0ff18ea955faa7add952a27bd687cea0e0d1))
* **ws:** reconnect current session after visibility restore ([#547](https://github.com/The-Vibe-Company/companion/issues/547)) ([0cc1cc6](https://github.com/The-Vibe-Company/companion/commit/0cc1cc6bf46f5eda5ebd25d4e9511ad255024ede))


### Reverts

* **plugins:** remove event-driven plugin runtime ([#260](https://github.com/The-Vibe-Company/companion/issues/260)) ([ea8011a](https://github.com/The-Vibe-Company/companion/commit/ea8011a714b9bdac096eb7bce8a6eca9b71e0eb1))


### Code Refactoring

* **agents:** remove Vercel Chat SDK entirely, keep webhooks + Linear Agent SDK ([#493](https://github.com/The-Vibe-Company/companion/issues/493)) ([64a39f6](https://github.com/The-Vibe-Company/companion/commit/64a39f6d01746fa3894b062e5a23d154f7e668bb))
* **assistant:** remove Companion assistant feature ([#305](https://github.com/The-Vibe-Company/companion/issues/305)) ([7888288](https://github.com/The-Vibe-Company/companion/commit/7888288fb1515dd97c8db807e4d5e763ab087bd3))
* **frontend:** stabilize frontend with dead code removal, memory leak fixes, and component extraction ([#375](https://github.com/The-Vibe-Company/companion/issues/375)) ([b232a2e](https://github.com/The-Vibe-Company/companion/commit/b232a2e709ae71d0109fdcf8dfe0d7d51c202a83))
* improve type safety by fixing CLIMessage discriminated union ([#83](https://github.com/The-Vibe-Company/companion/issues/83)) ([2f922ef](https://github.com/The-Vibe-Company/companion/commit/2f922efb012b52bf6c7f49c7e6a193b3bc609e0d))
* rebrand the-vibe-companion to the-companion ([#162](https://github.com/The-Vibe-Company/companion/issues/162)) ([1bd18f1](https://github.com/The-Vibe-Company/companion/commit/1bd18f155aa3cd3079c0971ba980a1e6f154fb70))
* **server:** decompose ws-bridge into event pipeline ([#535](https://github.com/The-Vibe-Company/companion/issues/535)) ([5059845](https://github.com/The-Vibe-Company/companion/commit/5059845e73f9c2bff63ac9c4c8358fbccc5be06e))
* **server:** extract SessionOrchestrator for unified session lifecycle ([#533](https://github.com/The-Vibe-Company/companion/issues/533)) ([945b596](https://github.com/The-Vibe-Company/companion/commit/945b596423695c13e15d9fd0ff117a25d43a69a1))
* **server:** introduce unified IBackendAdapter for Claude & Codex ([#543](https://github.com/The-Vibe-Company/companion/issues/543)) ([18337b8](https://github.com/The-Vibe-Company/companion/commit/18337b824b8d1465eb7fca67c9002729dee764bb))
* **server:** modularize routes and ws bridge architecture ([#379](https://github.com/The-Vibe-Company/companion/issues/379)) ([3043e1b](https://github.com/The-Vibe-Company/companion/commit/3043e1bbffac5bc02c8a25dbdeba1e4f31177a65))
* **store:** migrate frontend store to domain-based slice architecture ([#534](https://github.com/The-Vibe-Company/companion/issues/534)) ([08739a8](https://github.com/The-Vibe-Company/companion/commit/08739a8df1593c553ae958727d81a7df92acd43e))
* **ui:** redesign sidebar session list for better visual hierarchy ([#539](https://github.com/The-Vibe-Company/companion/issues/539)) ([728702e](https://github.com/The-Vibe-Company/companion/commit/728702ec791aa3ff0d0b14879a3b68c8c952144d))

## [0.87.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.86.0...the-companion-v0.87.0) (2026-03-15)


### Features

* add Linux systemd support for service install/uninstall ([#169](https://github.com/The-Vibe-Company/companion/issues/169)) ([73fb3f7](https://github.com/The-Vibe-Company/companion/commit/73fb3f721efde79fec50f9c74a4f078f821c35d3))
* add MCP server management support ([#198](https://github.com/The-Vibe-Company/companion/issues/198)) ([018cf1f](https://github.com/The-Vibe-Company/companion/commit/018cf1f65ea5e281c19a39367f8cccf14ac56c1f))
* Add permission & plan approval E2E tests ([#6](https://github.com/The-Vibe-Company/companion/issues/6)) ([8590a68](https://github.com/The-Vibe-Company/companion/commit/8590a68657f0a06e94795a179ad4bbedae782c63))
* add release-please for automated npm publishing ([#24](https://github.com/The-Vibe-Company/companion/issues/24)) ([93b24ee](https://github.com/The-Vibe-Company/companion/commit/93b24ee4a12b3f32e81f59a348b25e89aaa86dce))
* **agents:** add conversational chat SDK, cloud relay, and runs view ([#471](https://github.com/The-Vibe-Company/companion/issues/471)) ([e8420c8](https://github.com/The-Vibe-Company/companion/commit/e8420c824cc07b8bb374ec15b6b01653e94daef6))
* **agents:** add Linear Agent Interaction SDK integration ([#486](https://github.com/The-Vibe-Company/companion/issues/486)) ([64b838d](https://github.com/The-Vibe-Company/companion/commit/64b838de84c4c5b21ee4b43d6853f36975a6923b))
* **agents:** add per-agent chat platform credentials ([#477](https://github.com/The-Vibe-Company/companion/issues/477)) ([afb9557](https://github.com/The-Vibe-Company/companion/commit/afb95575615516600a284666f6f55c5c121e9650))
* **agents:** add reusable agent system with triggers, MCP, and scheduling ([#397](https://github.com/The-Vibe-Company/companion/issues/397)) ([1849d5d](https://github.com/The-Vibe-Company/companion/commit/1849d5d7c2a2b3d4036f8b2aebd1adc84f14258e))
* **ai-validator:** add actionable error reasons for AI validation failures ([#457](https://github.com/The-Vibe-Company/companion/issues/457)) ([ab5455e](https://github.com/The-Vibe-Company/companion/commit/ab5455e33d7c148a62e8abb81c31306b4ed3d50f))
* allow dev server access over Tailscale/LAN ([#33](https://github.com/The-Vibe-Company/companion/issues/33)) ([9599d7a](https://github.com/The-Vibe-Company/companion/commit/9599d7ad4e2823d51c8fa262e1dcd96eeb056244))
* **assistant:** add Companion — persistent AI assistant session ([#268](https://github.com/The-Vibe-Company/companion/issues/268)) ([ec0e90b](https://github.com/The-Vibe-Company/companion/commit/ec0e90b8b58f0ec09104590b182941a4d7c9b503))
* **browser:** add browser preview for containerized sessions ([#505](https://github.com/The-Vibe-Company/companion/issues/505)) ([2e61e76](https://github.com/The-Vibe-Company/companion/commit/2e61e768ec3a99dea37212fe39bff3681ededdc9))
* **browser:** add browser preview tab with dual-mode support (container VNC + host proxy) ([#508](https://github.com/The-Vibe-Company/companion/issues/508)) ([4a30f96](https://github.com/The-Vibe-Company/companion/commit/4a30f9699d7ccfa749a1c0cf0477dbc2b433b21f))
* claude.md update ([7fa4e7a](https://github.com/The-Vibe-Company/companion/commit/7fa4e7adfdc7c409cfeed4e8a11f237ff0572234))
* **cli:** add service install/uninstall and separate dev/prod ports ([#155](https://github.com/The-Vibe-Company/companion/issues/155)) ([a4e5ba6](https://github.com/The-Vibe-Company/companion/commit/a4e5ba6ced2cc8041f61b303b0205f36e50b7594))
* **cli:** add stop and restart service commands ([#185](https://github.com/The-Vibe-Company/companion/issues/185)) ([04da8e5](https://github.com/The-Vibe-Company/companion/commit/04da8e5a3d3f0e363f662cdd6bca6145eaec479f))
* **cli:** start and stop Companion via daemon service ([#201](https://github.com/The-Vibe-Company/companion/issues/201)) ([39e2b79](https://github.com/The-Vibe-Company/companion/commit/39e2b79a6dbb70e7c7dcaf3ccbaf2116ac26b43a))
* **codex:** add offline protocol compatibility guardrails and playground coverage ([#194](https://github.com/The-Vibe-Company/companion/issues/194)) ([bf0a43e](https://github.com/The-Vibe-Company/companion/commit/bf0a43e5fdc791166e76391c0ee1ad3cf18dae10))
* **codex:** add plan mode with runtime Auto↔Plan toggle ([#325](https://github.com/The-Vibe-Company/companion/issues/325)) ([21ef723](https://github.com/The-Vibe-Company/companion/commit/21ef7237b9666ebd4cc5689c5db05a4b26f10bdd))
* **composer:** pre-populate slash commands and skills on session creation ([#500](https://github.com/The-Vibe-Company/companion/issues/500)) ([79b4664](https://github.com/The-Vibe-Company/companion/commit/79b466417631ab9f345e05d6d3d55d1786cdf398))
* **containers:** add Codex CLI support in Docker sessions ([#290](https://github.com/The-Vibe-Company/companion/issues/290)) ([992604b](https://github.com/The-Vibe-Company/companion/commit/992604b229542de87cacd8547c7d74955b05c5d8))
* **containers:** implement workspace isolation and git auth seeding in Docker sessions ([d651cc3](https://github.com/The-Vibe-Company/companion/commit/d651cc3144f65c939bdcb91f7f6900951a161552))
* **containers:** pull Docker images from ghcr.io + session creation progress UI ([#281](https://github.com/The-Vibe-Company/companion/issues/281)) ([e87cfae](https://github.com/The-Vibe-Company/companion/commit/e87cfaed99010c37e12eca5adcaa30e8e5c07cb6))
* **containers:** replace git worktree isolation with Docker container-based sessions ([#277](https://github.com/The-Vibe-Company/companion/issues/277)) ([92a6172](https://github.com/The-Vibe-Company/companion/commit/92a6172db4bfa4bef613f21fa1bc243c848f7b9d))
* **containers:** seed git auth (gitconfig + gh token) in Docker sessions ([198be0e](https://github.com/The-Vibe-Company/companion/commit/198be0ef7465e3d355e34945fa67151e0457f096))
* Corriger menu dossier mobile et décalage clavier ([#151](https://github.com/The-Vibe-Company/companion/issues/151)) ([8068925](https://github.com/The-Vibe-Company/companion/commit/8068925f6a5ec5c6b7a40b36398bd4f9be04708d))
* **cron:** add scheduled task system for autonomous sessions ([#84](https://github.com/The-Vibe-Company/companion/issues/84)) ([e02c55a](https://github.com/The-Vibe-Company/companion/commit/e02c55a079bb0f81b71bc7a1fd44b23181d97bb1))
* Development environment setup ([#472](https://github.com/The-Vibe-Company/companion/issues/472)) ([99fed7c](https://github.com/The-Vibe-Company/companion/commit/99fed7c1e35315e9bcec79ebd937010019796e20))
* **diff:** add diff base setting (last commit vs default branch) ([#308](https://github.com/The-Vibe-Company/companion/issues/308)) ([2a7f427](https://github.com/The-Vibe-Company/companion/commit/2a7f4271ef021db67c5b57d6509fe54853e930cc))
* **diff:** use git diff as source of truth; show A/M/D status icons and deleted files ([#385](https://github.com/The-Vibe-Company/companion/issues/385)) ([d1e0db5](https://github.com/The-Vibe-Company/companion/commit/d1e0db5f9b94bd5fe055455bf6b4f69714e350f5))
* **docker:** add Cubic CLI to the-companion image ([#499](https://github.com/The-Vibe-Company/companion/issues/499)) ([2b45aaa](https://github.com/The-Vibe-Company/companion/commit/2b45aaa2790e41cff2c940adb26106ddf06729ef))
* **docker:** background image pulls and streaming creation progress ([#311](https://github.com/The-Vibe-Company/companion/issues/311)) ([f3a7a5e](https://github.com/The-Vibe-Company/companion/commit/f3a7a5e48bbb371b828f8ffe53c8ad3448f1c07b))
* e2e permissions plans ([#9](https://github.com/The-Vibe-Company/companion/issues/9)) ([53b38bf](https://github.com/The-Vibe-Company/companion/commit/53b38bfd4e773454492a3fea10e8db7ffd3fd768))
* **editor:** move VS Code editor to dedicated tab with host fallback ([#358](https://github.com/The-Vibe-Company/companion/issues/358)) ([c169027](https://github.com/The-Vibe-Company/companion/commit/c169027ae77f28b9d491c4172b1e01e2af95c3a7))
* Fix Diffs panel for worktree/relative paths and untracked files ([#165](https://github.com/The-Vibe-Company/companion/issues/165)) ([6810643](https://github.com/The-Vibe-Company/companion/commit/681064328d2bf3f4fc5c3a1867abc1536d2d54f3))
* **folder-picker:** redesign with accessibility, keyboard nav, breadcrumbs, and search ([#568](https://github.com/The-Vibe-Company/companion/issues/568)) ([2d76819](https://github.com/The-Vibe-Company/companion/commit/2d768195b60fead3853e02dd3c160987975e42dc))
* Hide successful no-output command results ([#139](https://github.com/The-Vibe-Company/companion/issues/139)) ([a66e386](https://github.com/The-Vibe-Company/companion/commit/a66e386491e6887c5684cd70f63cc49cac0a64b7))
* **home:** redesign HomePage selectors into grouped sections ([#566](https://github.com/The-Vibe-Company/companion/issues/566)) ([6c5d255](https://github.com/The-Vibe-Company/companion/commit/6c5d255cfc860f2cb4c8c66357afec34ea3b2f3d))
* **integrations:** add linear setup, issue search, and startup context ([#326](https://github.com/The-Vibe-Company/companion/issues/326)) ([4612288](https://github.com/The-Vibe-Company/companion/commit/461228845965c45236c0e492f6bef50b71e80a24))
* **integrations:** add Tailscale Funnel integration for one-click HTTPS ([#482](https://github.com/The-Vibe-Company/companion/issues/482)) ([a79f1fd](https://github.com/The-Vibe-Company/companion/commit/a79f1fd4f45dad176a2f718029e4c6625cdd7f02))
* **integrations:** associate Linear ticket with session in TaskPanel ([#333](https://github.com/The-Vibe-Company/companion/issues/333)) ([943bf36](https://github.com/The-Vibe-Company/companion/commit/943bf36cd3f8fbdfc3f73fa48e7d9cd76fd12ea4))
* **integrations:** attach Linear project to git repo and show recent issues on homepage ([#331](https://github.com/The-Vibe-Company/companion/issues/331)) ([54239d7](https://github.com/The-Vibe-Company/companion/commit/54239d76f12cc7fea06f76ecd4957b8c06a50f05))
* **integrations:** auto-transition Linear issue to In Progress on session launch ([#332](https://github.com/The-Vibe-Company/companion/issues/332)) ([1df0c8c](https://github.com/The-Vibe-Company/companion/commit/1df0c8cb1d9c82f2756047af661611640de42836))
* **landing:** add marketing landing page for thecompanion.sh ([#128](https://github.com/The-Vibe-Company/companion/issues/128)) ([170b89c](https://github.com/The-Vibe-Company/companion/commit/170b89c72012dfb0ba68239a7665634d65275aa3))
* **linear:** add guided Linear Agent setup wizard ([#522](https://github.com/The-Vibe-Company/companion/issues/522)) ([0bf218d](https://github.com/The-Vibe-Company/companion/commit/0bf218de9fd078c5fc190224b0f620392fe71759))
* **linear:** auto-create recommended branch when starting session with Linear issue ([#329](https://github.com/The-Vibe-Company/companion/issues/329)) ([51972b7](https://github.com/The-Vibe-Company/companion/commit/51972b78b32f6a7b2701016b55bf0675a4e13bc3))
* **linear:** inject Linear context into CLI system prompt ([#497](https://github.com/The-Vibe-Company/companion/issues/497)) ([db0ae68](https://github.com/The-Vibe-Company/companion/commit/db0ae6843da948273844acb2f7f9adafa05a42a3))
* **linear:** support multiple Linear connections with API key injection ([#496](https://github.com/The-Vibe-Company/companion/issues/496)) ([3c76a4b](https://github.com/The-Vibe-Company/companion/commit/3c76a4b8331f1519be1abb34476e53186dd57b48))
* Menu esthétique ergonomie ([#474](https://github.com/The-Vibe-Company/companion/issues/474)) ([033a854](https://github.com/The-Vibe-Company/companion/commit/033a8547d18bee4fd12b71fadb9322a1f445ef9c))
* **multi-agent:** enable codex by default and improve subagent UI ([#444](https://github.com/The-Vibe-Company/companion/issues/444)) ([973ca5f](https://github.com/The-Vibe-Company/companion/commit/973ca5facc9f9c1b36b3b48f0d7183c8fa54da47))
* OpenRouter-based session auto-naming + settings page ([#168](https://github.com/The-Vibe-Company/companion/issues/168)) ([a86b1e7](https://github.com/The-Vibe-Company/companion/commit/a86b1e711ff1c38985bb3d622c6ec372a266637e))
* **platform:** add Companion Cloud managed platform foundation ([#401](https://github.com/The-Vibe-Company/companion/issues/401)) ([cdd6a0c](https://github.com/The-Vibe-Company/companion/commit/cdd6a0c1df616ffd16439339b0be745c812ad16a))
* **platform:** add hetzner provider and instance scaling ([#525](https://github.com/The-Vibe-Company/companion/issues/525)) ([4618efa](https://github.com/The-Vibe-Company/companion/commit/4618efad9fe4cf4dae634773784fe76460aa639a))
* **platform:** non-blocking instance creation with SSE streaming ([#518](https://github.com/The-Vibe-Company/companion/issues/518)) ([5972d60](https://github.com/The-Vibe-Company/companion/commit/5972d60954e1f34b010811e2d47caafa02557d84))
* **plugins:** add event-driven plugin runtime with frontend integration ([#251](https://github.com/The-Vibe-Company/companion/issues/251)) ([fdc7418](https://github.com/The-Vibe-Company/companion/commit/fdc7418b7e0a0e17e31e0dbeaf45a7c0fad810cc))
* **prompts:** add global prompt library with @ insertion ([#319](https://github.com/The-Vibe-Company/companion/issues/319)) ([10b97b4](https://github.com/The-Vibe-Company/companion/commit/10b97b450c26e57ee0a2a5c96f42bc2c27cbb0c7))
* protocol conformance fixes and improved E2E tests ([#14](https://github.com/The-Vibe-Company/companion/issues/14)) ([51b13b9](https://github.com/The-Vibe-Company/companion/commit/51b13b9d647de6c92881b1abb61161f39152e0ef))
* Redesign README as a landing page with API-first documentation ([#7](https://github.com/The-Vibe-Company/companion/issues/7)) ([a59e1b4](https://github.com/The-Vibe-Company/companion/commit/a59e1b4604baf87faa32af7d62e4846afae49dbe))
* **routing:** add session ID to URL hash for deep-linking ([#289](https://github.com/The-Vibe-Company/companion/issues/289)) ([ddd15ac](https://github.com/The-Vibe-Company/companion/commit/ddd15ac194390eb7b7bf4d7ff0850d71b2ff498a))
* **sandbox:** add init script testing and remove Dockerfile support ([#520](https://github.com/The-Vibe-Company/companion/issues/520)) ([39dc238](https://github.com/The-Vibe-Company/companion/commit/39dc238da6a4922e39bce5f1c71064f37c1c5a08))
* **sandbox:** enable sandbox system for Codex backend ([#521](https://github.com/The-Vibe-Company/companion/issues/521)) ([ea856b1](https://github.com/The-Vibe-Company/companion/commit/ea856b1668e4132e2aacbcf30e3ef43b61011f61))
* **sandbox:** separate sandbox from environment management ([#516](https://github.com/The-Vibe-Company/companion/issues/516)) ([d38dcc3](https://github.com/The-Vibe-Company/companion/commit/d38dcc34623048fdf881584691f9dabfad025d0d))
* **server:** add always-on session recorder with line-based rotation ([#262](https://github.com/The-Vibe-Company/companion/issues/262)) ([369df07](https://github.com/The-Vibe-Company/companion/commit/369df07642f74f7abb523ed0323912f4f6b3d989))
* **server:** add log file persistence with automatic rotation ([#554](https://github.com/The-Vibe-Company/companion/issues/554)) ([52d1cc0](https://github.com/The-Vibe-Company/companion/commit/52d1cc036561e6a9b4c9044f6391293c2c43b0c4))
* **server:** add runtime observability and reliability metrics ([#550](https://github.com/The-Vibe-Company/companion/issues/550)) ([4fdadd3](https://github.com/The-Vibe-Company/companion/commit/4fdadd3013503a882482c0c16e7f82008201cf0b))
* **server:** allow configuring session storage directory via COMPANION_SESSION_DIR ([#266](https://github.com/The-Vibe-Company/companion/issues/266)) ([3a63bc9](https://github.com/The-Vibe-Company/companion/commit/3a63bc915a16844aa2fbf33f08b60587efb9ea4a))
* **server:** formalize session state machine and transitions ([#541](https://github.com/The-Vibe-Company/companion/issues/541)) ([0cc85c1](https://github.com/The-Vibe-Company/companion/commit/0cc85c1703220d949ce0ca6f8f56d876ed59387d))
* **server:** implement typed internal event bus ([#536](https://github.com/The-Vibe-Company/companion/issues/536)) ([d8fa90b](https://github.com/The-Vibe-Company/companion/commit/d8fa90b7a38892267f1676187dece78ee272d308))
* **session-ui:** redesign tabs, terminal persistence and composer ([#306](https://github.com/The-Vibe-Company/companion/issues/306)) ([4a7fe9f](https://github.com/The-Vibe-Company/companion/commit/4a7fe9f4bdeef0dd41bb24d16dd530ed8c6e1939))
* **session:** add VS Code editor pane beside shell ([#354](https://github.com/The-Vibe-Company/companion/issues/354)) ([ab10a8d](https://github.com/The-Vibe-Company/companion/commit/ab10a8d09f200ba38a3ee3138505a868b94ace25))
* **settings:** add application update controls to settings ([#234](https://github.com/The-Vibe-Company/companion/issues/234)) ([17760af](https://github.com/The-Vibe-Company/companion/commit/17760afb3cade5e325b7771cabbe0f78034512e5))
* **settings:** add public URL config + guided Linear webhook setup ([#478](https://github.com/The-Vibe-Company/companion/issues/478)) ([18f08d3](https://github.com/The-Vibe-Company/companion/commit/18f08d35ea412c5a81f0918197ea23a90f485a97))
* **sidebar:** add external links to docs, GitHub, and website ([#468](https://github.com/The-Vibe-Company/companion/issues/468)) ([6fe561e](https://github.com/The-Vibe-Company/companion/commit/6fe561e83fbdd90359bee7bf76587256b35d0704))
* **sidebar:** group sound and alerts under notification ([#203](https://github.com/The-Vibe-Company/companion/issues/203)) ([0077e75](https://github.com/The-Vibe-Company/companion/commit/0077e75208e7505a53db8a829a9480a77b8c3916))
* **sidebar:** redesign footer nav from grid to vertical list ([#470](https://github.com/The-Vibe-Company/companion/issues/470)) ([8fdd9f6](https://github.com/The-Vibe-Company/companion/commit/8fdd9f6b1b91e5cb311abfd46ee122358c2cd553))
* **sidebar:** redesign left sidebar navigation and sessions list ([#365](https://github.com/The-Vibe-Company/companion/issues/365)) ([000a748](https://github.com/The-Vibe-Company/companion/commit/000a7483c4fe7ad1df9dc8b1fa98ff0740c1c303))
* **sidebar:** redesign session items with status-first layout ([#368](https://github.com/The-Vibe-Company/companion/issues/368)) ([7287cfc](https://github.com/The-Vibe-Company/companion/commit/7287cfcb54cadbc35f1dff2ea7f0e42042b89124))
* simplified claude() API, unified endpoints, and landing page README ([#12](https://github.com/The-Vibe-Company/companion/issues/12)) ([aa2e535](https://github.com/The-Vibe-Company/companion/commit/aa2e535fe0a83b726ff2a2c08359e55973a9136b))
* **skills:** add new skills for design enhancement and adaptation ([a1643c4](https://github.com/The-Vibe-Company/companion/commit/a1643c4d4713168375c4dc4360be91d3903766ad))
* **telemetry:** add posthog analytics, opt-out controls, and CI env wiring ([#238](https://github.com/The-Vibe-Company/companion/issues/238)) ([743aeab](https://github.com/The-Vibe-Company/companion/commit/743aeab86aa5b9141c86f605bbd3572694c80113))
* **terminal:** add quick session terminal tabs for host and docker ([#299](https://github.com/The-Vibe-Company/companion/issues/299)) ([e4dfc51](https://github.com/The-Vibe-Company/companion/commit/e4dfc5141c54a898b0a5d4583ef3733b23a7d25d))
* The Vibe Companion complete web UI rewrite + npm package ([#23](https://github.com/The-Vibe-Company/companion/issues/23)) ([0bdc77a](https://github.com/The-Vibe-Company/companion/commit/0bdc77a81b21cd9d08ba29ea48844e73df3a1852))
* trigger release for statusline capture ([#19](https://github.com/The-Vibe-Company/companion/issues/19)) ([cedc9df](https://github.com/The-Vibe-Company/companion/commit/cedc9dfb7445344bdb43a1a756f1d2e538e08c76))
* **ui:** add compacting context indicator in message feed ([#462](https://github.com/The-Vibe-Company/companion/issues/462)) ([9bfab3c](https://github.com/The-Vibe-Company/companion/commit/9bfab3c8786d0273da0bb247c3f6bcd71028608c))
* **ui:** add full-screen session launch overlay ([#287](https://github.com/The-Vibe-Company/companion/issues/287)) ([0f31196](https://github.com/The-Vibe-Company/companion/commit/0f3119629de91271a0f3d92da2124f5028fe543b))
* **ui:** enhanced tool rendering, tool_progress, and Codex session details ([#264](https://github.com/The-Vibe-Company/companion/issues/264)) ([a12963c](https://github.com/The-Vibe-Company/companion/commit/a12963cd014643fdd6785b03ad9e57016c1f7219))
* **ui:** make right sidebar modular with inline configuration ([#345](https://github.com/The-Vibe-Company/companion/issues/345)) ([a9a7905](https://github.com/The-Vibe-Company/companion/commit/a9a7905374e2dcf0c173b3fa9f04a7f209f75a6f))
* **ui:** show session name in top bar ([#228](https://github.com/The-Vibe-Company/companion/issues/228)) ([a9dc926](https://github.com/The-Vibe-Company/companion/commit/a9dc926d761c2dbbef741a2e7b05ecba29bd29b8))
* **update:** add Docker image update dialog after app update ([#526](https://github.com/The-Vibe-Company/companion/issues/526)) ([7b18479](https://github.com/The-Vibe-Company/companion/commit/7b184796a2b33113fa0fe159e1a96e6de36673f0))
* **web:** adaptive server-side PR polling with WebSocket push ([#178](https://github.com/The-Vibe-Company/companion/issues/178)) ([57939e4](https://github.com/The-Vibe-Company/companion/commit/57939e4030a4b0e5a7dae39d93c34944e3bdff0f))
* **web:** add @ mention prompt support to home page input ([#419](https://github.com/The-Vibe-Company/companion/issues/419)) ([94dbb4e](https://github.com/The-Vibe-Company/companion/commit/94dbb4e4d44317aa823125678b6210f5c6adee96))
* **web:** add auth, PWA, process panel, editor/files, page redesigns, and theme polish ([#396](https://github.com/The-Vibe-Company/companion/issues/396)) ([cb2f101](https://github.com/The-Vibe-Company/companion/commit/cb2f101d7c2764fbaa0d582ed1022763706c9283))
* **web:** add browser web notifications ([#191](https://github.com/The-Vibe-Company/companion/issues/191)) ([092c59a](https://github.com/The-Vibe-Company/companion/commit/092c59aff620aa2b2eac51903c01ad7cb0c4bc8e))
* **web:** add CLAUDE.md editor button in TopBar ([#170](https://github.com/The-Vibe-Company/companion/issues/170)) ([f553b9b](https://github.com/The-Vibe-Company/companion/commit/f553b9b86842f0b47c0bf24b08903e0352b7b078))
* **web:** add Clawd-inspired pixel art logo and favicon ([#70](https://github.com/The-Vibe-Company/companion/issues/70)) ([b3994ef](https://github.com/The-Vibe-Company/companion/commit/b3994eff2eac62c3cf8f40a8c31b720c910a7601))
* **web:** add component playground and ExitPlanMode display ([#36](https://github.com/The-Vibe-Company/companion/issues/36)) ([e958be7](https://github.com/The-Vibe-Company/companion/commit/e958be780f1b6e1a8f65daedbf968cdf6ef47798))
* **web:** add create Linear issue button in context section ([#421](https://github.com/The-Vibe-Company/companion/issues/421)) ([22e658c](https://github.com/The-Vibe-Company/companion/commit/22e658c1c0c533a058887d12ebefbbee68e10d3c))
* **web:** add Docker Builder page and refactor Environment UI ([#454](https://github.com/The-Vibe-Company/companion/issues/454)) ([c97dc9e](https://github.com/The-Vibe-Company/companion/commit/c97dc9e52a49528b5e7a64bbf518c33f630d2853))
* **web:** add embedded code editor with file tree, changed files tracking, and diff view ([#81](https://github.com/The-Vibe-Company/companion/issues/81)) ([3ed0957](https://github.com/The-Vibe-Company/companion/commit/3ed095790c73edeef911ab4c73d74f1998100c5c))
* **web:** add embedded terminal in sidebar ([#175](https://github.com/The-Vibe-Company/companion/issues/175)) ([e711c5d](https://github.com/The-Vibe-Company/companion/commit/e711c5d5ef40edfa9c265642383a4c526b9b3ece))
* **web:** add git worktree support for isolated multi-branch sessions ([#64](https://github.com/The-Vibe-Company/companion/issues/64)) ([fee39d6](https://github.com/The-Vibe-Company/companion/commit/fee39d62986cd99700ba78c84a1f586331955ff8))
* **web:** add GitHub PR status to TaskPanel sidebar ([#166](https://github.com/The-Vibe-Company/companion/issues/166)) ([6ace3b2](https://github.com/The-Vibe-Company/companion/commit/6ace3b2944ec9e9082a11a45fe0798f0f5f41e55))
* **web:** add missing message-flow components to Playground ([#156](https://github.com/The-Vibe-Company/companion/issues/156)) ([ef6c27d](https://github.com/The-Vibe-Company/companion/commit/ef6c27dfa950c11b09394c74c4452c0b02aed8fb))
* **web:** add notification sound on task completion ([#99](https://github.com/The-Vibe-Company/companion/issues/99)) ([337c735](https://github.com/The-Vibe-Company/companion/commit/337c735e8267f076ada4b9ef01632d37376ec2d0))
* **web:** add OpenAI Codex CLI backend integration ([#100](https://github.com/The-Vibe-Company/companion/issues/100)) ([54e3c1a](https://github.com/The-Vibe-Company/companion/commit/54e3c1a2b359719d7983fa9ee857507e1446f505))
* **web:** add per-session usage limits with OAuth refresh and Codex support ([24ebd32](https://github.com/The-Vibe-Company/companion/commit/24ebd32f5ec617290b6b93e8bc76972a3b80d6a9))
* **web:** add permission suggestions and pending permission indicators ([10422c1](https://github.com/The-Vibe-Company/companion/commit/10422c1464b6ad4bc45eb90e6cd9ebbc0ebeac92))
* **web:** add prerelease update channel and preview CI pipeline ([#451](https://github.com/The-Vibe-Company/companion/issues/451)) ([6799c6f](https://github.com/The-Vibe-Company/companion/commit/6799c6f46124ff2da61d7612f344fbd23da9ec69))
* **web:** add PWA support for mobile home screen install ([#116](https://github.com/The-Vibe-Company/companion/issues/116)) ([85e605f](https://github.com/The-Vibe-Company/companion/commit/85e605fd758ee952e0d5b1dbc6f7065b514844a7))
* **web:** add update-available banner with auto-update for service mode ([#158](https://github.com/The-Vibe-Company/companion/issues/158)) ([727bd7f](https://github.com/The-Vibe-Company/companion/commit/727bd7fbd16557fd63ce41632592c1485e69713c))
* **web:** add usage limits display in session panel ([#97](https://github.com/The-Vibe-Company/companion/issues/97)) ([d29f489](https://github.com/The-Vibe-Company/companion/commit/d29f489ed9951d36ff45ec240410ffd8ffdf05eb))
* **web:** archive sessions instead of deleting them ([#56](https://github.com/The-Vibe-Company/companion/issues/56)) ([489d608](https://github.com/The-Vibe-Company/companion/commit/489d6087fc99b9131386547edaf3bd303a114090))
* **web:** enlarge homepage logo as hero element ([#71](https://github.com/The-Vibe-Company/companion/issues/71)) ([18ead74](https://github.com/The-Vibe-Company/companion/commit/18ead7436d3ebbe9d766754ddb17aa504c63703f))
* **web:** git fetch on branch picker open ([#72](https://github.com/The-Vibe-Company/companion/issues/72)) ([f110405](https://github.com/The-Vibe-Company/companion/commit/f110405edbd0f00454edd65ed72197daf0293182))
* **web:** git info display, folder dropdown fix, dev workflow ([#43](https://github.com/The-Vibe-Company/companion/issues/43)) ([1fe2069](https://github.com/The-Vibe-Company/companion/commit/1fe2069a7db17b410e383f883c934ee1662c2171))
* **web:** git worktree support with branch picker and git pull ([#65](https://github.com/The-Vibe-Company/companion/issues/65)) ([4d0c9c8](https://github.com/The-Vibe-Company/companion/commit/4d0c9c83f4fe13be863313d6c945ce0b671a7f8a))
* **web:** group sidebar sessions by project directory ([#117](https://github.com/The-Vibe-Company/companion/issues/117)) ([deceb59](https://github.com/The-Vibe-Company/companion/commit/deceb599975f53141e9c0bd6c7675437f96978b8))
* **web:** implement AI validation mode for permission requests ([#420](https://github.com/The-Vibe-Company/companion/issues/420)) ([3436175](https://github.com/The-Vibe-Company/companion/commit/3436175dfb66810584ef168ad943f0e47086623d))
* **web:** improve streaming reliability and session branching controls ([#381](https://github.com/The-Vibe-Company/companion/issues/381)) ([200ab34](https://github.com/The-Vibe-Company/companion/commit/200ab34f42969e09c1a1e9bbb0ba6df44b791a6e))
* **web:** increase recorder max lines from 100k to 1M ([#426](https://github.com/The-Vibe-Company/companion/issues/426)) ([cf7a70b](https://github.com/The-Vibe-Company/companion/commit/cf7a70bf107722c48c784d8ca829196171ef27e3))
* **web:** make AI validation configurable per session ([#428](https://github.com/The-Vibe-Company/companion/issues/428)) ([bfec31a](https://github.com/The-Vibe-Company/companion/commit/bfec31a29e15441e1e3c251752d4570b6950692f))
* **web:** make saved prompts targetable by project scope or global ([#448](https://github.com/The-Vibe-Company/companion/issues/448)) ([805eb73](https://github.com/The-Vibe-Company/companion/commit/805eb73c7f3138a6feb5ad33a485dc60d9364a0a))
* **web:** move git fetch/checkout/pull inside Docker container ([#422](https://github.com/The-Vibe-Company/companion/issues/422)) ([02b22fa](https://github.com/The-Vibe-Company/companion/commit/02b22fa57dab59d95bf3a812c6800a1cdd121975))
* **web:** move git fetch/checkout/pull inside Docker container ([#424](https://github.com/The-Vibe-Company/companion/issues/424)) ([8559dcf](https://github.com/The-Vibe-Company/companion/commit/8559dcf49a23d1969b17907f33c4ffcf91205f63))
* **web:** named environment profiles (~/.companion/envs/) ([#50](https://github.com/The-Vibe-Company/companion/issues/50)) ([eaa1a49](https://github.com/The-Vibe-Company/companion/commit/eaa1a497f3be61f2f71f9467e93fa2b65be19095))
* **web:** persist sessions to disk for dev mode resilience ([#45](https://github.com/The-Vibe-Company/companion/issues/45)) ([c943d00](https://github.com/The-Vibe-Company/companion/commit/c943d0047b728854f059e26facde950e08cdfe0c))
* **web:** prompt to transition Linear issue status on session archive ([#441](https://github.com/The-Vibe-Company/companion/issues/441)) ([e8ed5bd](https://github.com/The-Vibe-Company/companion/commit/e8ed5bd4a3b30f20dcd7e10d64f834752bed8b37))
* **web:** redesign session list with avatars, auto-reconnect, and git info ([#111](https://github.com/The-Vibe-Company/companion/issues/111)) ([8a7284b](https://github.com/The-Vibe-Company/companion/commit/8a7284b3c08dc301a879924aea133945697b037a))
* **web:** replace CodeMirror editor with unified diff viewer ([#160](https://github.com/The-Vibe-Company/companion/issues/160)) ([f9b6869](https://github.com/The-Vibe-Company/companion/commit/f9b686902011ffd194a118cc1cb022bac71eaa3b))
* **web:** replace folder picker dropdown with fixed-size modal ([#76](https://github.com/The-Vibe-Company/companion/issues/76)) ([979e395](https://github.com/The-Vibe-Company/companion/commit/979e395b530cdb21e6a073ba60e33ea8ac497e2a))
* **web:** replace OpenRouter by Anthropic for AI features ([#439](https://github.com/The-Vibe-Company/companion/issues/439)) ([40d794c](https://github.com/The-Vibe-Company/companion/commit/40d794c24f90cd31628a362c960ad135877326e9))
* **web:** session rename persistence + auto-generated titles ([#79](https://github.com/The-Vibe-Company/companion/issues/79)) ([e1dc58c](https://github.com/The-Vibe-Company/companion/commit/e1dc58ce8ab9a619d36f2261cce89b90cfdb70d6))
* **web:** warn when branch is behind remote before session creation ([#127](https://github.com/The-Vibe-Company/companion/issues/127)) ([ef89d5c](https://github.com/The-Vibe-Company/companion/commit/ef89d5c208ca5da006aaa88b78dbd647186fb0df))


### Bug Fixes

* add web/dist to gitignore ([#2](https://github.com/The-Vibe-Company/companion/issues/2)) ([b9ac264](https://github.com/The-Vibe-Company/companion/commit/b9ac264fbb99415517636517e8f503d40fe3253d))
* add Windows compatibility for binary resolution and process spawning ([#510](https://github.com/The-Vibe-Company/companion/issues/510)) ([79573af](https://github.com/The-Vibe-Company/companion/commit/79573af1243a74586f56b1cc5fd4558f76c2c69e))
* **agents:** add resilient webhook copy URL behavior ([#400](https://github.com/The-Vibe-Company/companion/issues/400)) ([07bbf9b](https://github.com/The-Vibe-Company/companion/commit/07bbf9b8e63ec9e20f0bb4ac52fd6d0d18614f71))
* **agents:** make webhook secret field editable for Linear/GitHub ([#485](https://github.com/The-Vibe-Company/companion/issues/485)) ([b3460db](https://github.com/The-Vibe-Company/companion/commit/b3460db75b5bec4ea116f41ea83e710c79566751))
* **agents:** replace emoji icons with SVG icon system ([#406](https://github.com/The-Vibe-Company/companion/issues/406)) ([d2ed31b](https://github.com/The-Vibe-Company/companion/commit/d2ed31b477e07d7f8d17e2a19c01599b45e05f69))
* always update statusLine settings on agent spawn ([#21](https://github.com/The-Vibe-Company/companion/issues/21)) ([71c343c](https://github.com/The-Vibe-Company/companion/commit/71c343cfd29fff3204ad0cc2986ff000d1be5adc))
* auto-accept workspace trust prompt and handle idle in ask() ([#16](https://github.com/The-Vibe-Company/companion/issues/16)) ([ded31b4](https://github.com/The-Vibe-Company/companion/commit/ded31b4cf9900f7ed8c3ff373ef16ae8f1e8a886))
* checkout selected branch when worktree mode is off ([#68](https://github.com/The-Vibe-Company/companion/issues/68)) ([500f3b1](https://github.com/The-Vibe-Company/companion/commit/500f3b112c5ccc646c7965344b5774efe1338377))
* **ci:** only tag Docker image as :latest on version tags ([63ca679](https://github.com/The-Vibe-Company/companion/commit/63ca67934ab6d4a9024f5aa6031b4e059baeca79))
* **ci:** rewrite coverage gate to enforce 80% on new/changed files ([#399](https://github.com/The-Vibe-Company/companion/issues/399)) ([e257897](https://github.com/The-Vibe-Company/companion/commit/e257897674024a5cad12f3468c73a7e2f9d7c799))
* **ci:** use bun run test instead of bun test in preview workflow ([#452](https://github.com/The-Vibe-Company/companion/issues/452)) ([f2e2f10](https://github.com/The-Vibe-Company/companion/commit/f2e2f10b7f74c9fb3126c9c9d2be1c74b43a3bf9))
* **ci:** use patch-core bump for preview npm versions (THE-216) ([#456](https://github.com/The-Vibe-Company/companion/issues/456)) ([c3c1115](https://github.com/The-Vibe-Company/companion/commit/c3c11156b33e2a5549293365d32107ccf93c8d51))
* **cli-launcher:** bypass shebang to use correct Node for Codex ([#223](https://github.com/The-Vibe-Company/companion/issues/223)) ([9fe1583](https://github.com/The-Vibe-Company/companion/commit/9fe158358880789ec80ea5bd5daf738a261089dc))
* **cli-launcher:** pass enriched PATH to spawned CLI/Codex processes ([#221](https://github.com/The-Vibe-Company/companion/issues/221)) ([661e8b4](https://github.com/The-Vibe-Company/companion/commit/661e8b45d9909b9e59b0ecb396a4fb7a143f2816))
* **cli:** auto-update restarts service reliably via explicit systemctl/launchctl ([#208](https://github.com/The-Vibe-Company/companion/issues/208)) ([33fa67e](https://github.com/The-Vibe-Company/companion/commit/33fa67ebd75609b9a7b8700ce67b1dd949663b06))
* **cli:** expose stop/restart in help and add test ([#188](https://github.com/The-Vibe-Company/companion/issues/188)) ([c307525](https://github.com/The-Vibe-Company/companion/commit/c30752545f2137fd7c03525d5bb7f5f8851271d4))
* **cli:** fix Linux systemd service management (start, auto-restart) ([#213](https://github.com/The-Vibe-Company/companion/issues/213)) ([fc1dd65](https://github.com/The-Vibe-Company/companion/commit/fc1dd65a9fd32958d47499af1b35992a0c10fe8e))
* **cli:** refresh systemd unit file on start/restart to prevent restart loops ([#215](https://github.com/The-Vibe-Company/companion/issues/215)) ([35f80d9](https://github.com/The-Vibe-Company/companion/commit/35f80d963b1f0f0feccf7215a9bd4711b4520a12))
* **cli:** resolve binaries via user shell PATH when running as service ([#216](https://github.com/The-Vibe-Company/companion/issues/216)) ([47e4967](https://github.com/The-Vibe-Company/companion/commit/47e4967215a5bfd84c8afc2a86ce42151c73d187))
* **codex:** auto-relaunch session when transport drops with browsers connected ([#484](https://github.com/The-Vibe-Company/companion/issues/484)) ([c0ec63b](https://github.com/The-Vibe-Company/companion/commit/c0ec63be8e9e1814e33eef2fc9b58da1b09e06b7))
* **codex:** fall back to thread/start when thread/resume fails on session restart ([#524](https://github.com/The-Vibe-Company/companion/issues/524)) ([36e4179](https://github.com/The-Vibe-Company/companion/commit/36e41794e8aef968786021a03e688802710c5e51))
* **codex:** fix 3 critical bugs in Codex backend integration ([#147](https://github.com/The-Vibe-Company/companion/issues/147)) ([0ec92db](https://github.com/The-Vibe-Company/companion/commit/0ec92db909c7be42f94cc21d2890c9c123702dd7))
* **codex:** handle init failure gracefully and isolate per-session CODEX_HOME ([#210](https://github.com/The-Vibe-Company/companion/issues/210)) ([f4efcea](https://github.com/The-Vibe-Company/companion/commit/f4efceace6c260de92df728335678b7bded3e144))
* **codex:** handle WS reconnection and idle kill for Codex sessions ([#530](https://github.com/The-Vibe-Company/companion/issues/530)) ([f26a6b8](https://github.com/The-Vibe-Company/companion/commit/f26a6b809d4671ec1dd2716e312a007ec0da83cd))
* **codex:** harden connection resilience and error recovery ([#569](https://github.com/The-Vibe-Company/companion/issues/569)) ([b71281e](https://github.com/The-Vibe-Company/companion/commit/b71281e4ded9bc62be52c57b4bc8497a92fc10cc))
* **codex:** harden reconnect message delivery and ws port allocation ([#557](https://github.com/The-Vibe-Company/companion/issues/557)) ([de9d3f5](https://github.com/The-Vibe-Company/companion/commit/de9d3f5f4a3a17f02cd8eb3d6969d706de50933c))
* **codex:** increase WS timeouts and auto-relaunch on RPC timeout ([#514](https://github.com/The-Vibe-Company/companion/issues/514)) ([2fcccf3](https://github.com/The-Vibe-Company/companion/commit/2fcccf39d72a59bc674b41e7d912297c3afce4eb))
* **codex:** normalize rate-limit reset timestamps ([#386](https://github.com/The-Vibe-Company/companion/issues/386)) ([f361696](https://github.com/The-Vibe-Company/companion/commit/f3616960e48dcddccc48c956621c819568157e49))
* **codex:** preserve parent id in task tool-use backfill ([#447](https://github.com/The-Vibe-Company/companion/issues/447)) ([a208ee4](https://github.com/The-Vibe-Company/companion/commit/a208ee42e09209866be39940c6fb2d480d9ecc5a))
* **codex:** prevent double disconnect callback and increase reconnect retries ([#567](https://github.com/The-Vibe-Company/companion/issues/567)) ([1dbc219](https://github.com/The-Vibe-Company/companion/commit/1dbc219a66f9ec85398c9efcaf5bc7b448bc4942))
* **codex:** resolve four stability issues breaking Codex sessions ([#562](https://github.com/The-Vibe-Company/companion/issues/562)) ([a978ab1](https://github.com/The-Vibe-Company/companion/commit/a978ab11269a01ef45d70204729aac526c212c6e))
* **codex:** resolve WebSocket reconnect and message sync issues ([#564](https://github.com/The-Vibe-Company/companion/issues/564)) ([f1e0041](https://github.com/The-Vibe-Company/companion/commit/f1e0041fea0502c8679f320ab0d8adb186c8c35e))
* **codex:** use container cwd for docker runtime context ([#313](https://github.com/The-Vibe-Company/companion/issues/313)) ([ba6347b](https://github.com/The-Vibe-Company/companion/commit/ba6347ba90e93ba3e750b13b8687b7e428484725))
* **containers:** rewrite SSH git remotes to HTTPS inside containers ([6c867e3](https://github.com/The-Vibe-Company/companion/commit/6c867e36cc7b76a94c59e646ba37813b4aea651b))
* **containers:** switch Docker registry from ghcr.io to Docker Hub ([525687e](https://github.com/The-Vibe-Company/companion/commit/525687e3e6d4eae3ab1125599c62881ee0ce80ac))
* **docker:** propagate host git identity into containers ([#310](https://github.com/The-Vibe-Company/companion/issues/310)) ([81be828](https://github.com/The-Vibe-Company/companion/commit/81be828db84efb74772ef4cb89d4d83fc5b4e9f5))
* **docker:** remove legacy companion-dev image support ([#295](https://github.com/The-Vibe-Company/companion/issues/295)) ([fe8cc2a](https://github.com/The-Vibe-Company/companion/commit/fe8cc2a57390a5ccd5e2d18605995c043cfa26b4))
* **docs:** update mintlify docs.json schema ([265c89e](https://github.com/The-Vibe-Company/companion/commit/265c89eb3480974458dc7e0ad135a1fbb5b306b3))
* **editor:** replace vscode tab with codemirror behind settings ([#372](https://github.com/The-Vibe-Company/companion/issues/372)) ([52bc626](https://github.com/The-Vibe-Company/companion/commit/52bc626fdb1a27a06c2e13a2ef6aa59a4f0da9f9))
* **homepage:** restore linear issue branch auto-selection ([#342](https://github.com/The-Vibe-Company/companion/issues/342)) ([01936e4](https://github.com/The-Vibe-Company/companion/commit/01936e4de89bd925c71d13034c91c95560b5e517))
* **integrations:** refine linear settings flow and home card UX ([#328](https://github.com/The-Vibe-Company/companion/issues/328)) ([443b3ec](https://github.com/The-Vibe-Company/companion/commit/443b3ecef48565f13d27c0a913d4504d1d0ef66e))
* **landing:** focus messaging on codex, mcp, terminal and secure remote setup ([#237](https://github.com/The-Vibe-Company/companion/issues/237)) ([80759a7](https://github.com/The-Vibe-Company/companion/commit/80759a7ed3209d8aebf1e108d3e0c68d7bb8824f))
* **linear:** add server-side cache to prevent API rate limiting ([#352](https://github.com/The-Vibe-Company/companion/issues/352)) ([843b585](https://github.com/The-Vibe-Company/companion/commit/843b5857a3aefd5ee304fa05aa60fa09d8add1b9))
* **linear:** refresh OAuth configured state after saving credentials ([#495](https://github.com/The-Vibe-Company/companion/issues/495)) ([db5998a](https://github.com/The-Vibe-Company/companion/commit/db5998a2752f0188432d4c726dc8d1fbc8768cca))
* **linear:** show only active issues and prioritize backlog ([#346](https://github.com/The-Vibe-Company/companion/issues/346)) ([c2a6e1a](https://github.com/The-Vibe-Company/companion/commit/c2a6e1a0b8d22d032b516a186d5e23db906fdfc2))
* **linear:** thread connectionId through CreateIssueModal for multi-connection support ([#498](https://github.com/The-Vibe-Company/companion/issues/498)) ([ccb8881](https://github.com/The-Vibe-Company/companion/commit/ccb8881066bafe9664f7cf3822f528d840499df1))
* make service stop actually stop on macOS and refresh stale update checks ([#192](https://github.com/The-Vibe-Company/companion/issues/192)) ([f608f64](https://github.com/The-Vibe-Company/companion/commit/f608f64887bf78b2cca909aa20bd87e4a897ce94))
* prevent WebSocket connection cycling and output replay ([#494](https://github.com/The-Vibe-Company/companion/issues/494)) ([91e2a22](https://github.com/The-Vibe-Company/companion/commit/91e2a22c039973e63031ebc8dcbdd92323254d8a))
* **protocol:** surface backend protocol drift early ([#559](https://github.com/The-Vibe-Company/companion/issues/559)) ([dc43fb9](https://github.com/The-Vibe-Company/companion/commit/dc43fb9ad285dba8a1e13f1f56566d32690a5f96))
* remove vibe alias, update repo URLs to companion ([#30](https://github.com/The-Vibe-Company/companion/issues/30)) ([4f7b47c](https://github.com/The-Vibe-Company/companion/commit/4f7b47cba86c278e89fe81292fea9b8b3e75c035))
* **repo:** add tailored greptile code review rules ([#258](https://github.com/The-Vibe-Company/companion/issues/258)) ([2030e55](https://github.com/The-Vibe-Company/companion/commit/2030e553015800b757716393ada8fe2b1527f5bf))
* scope permission requests to their session tab ([#35](https://github.com/The-Vibe-Company/companion/issues/35)) ([ef9f41c](https://github.com/The-Vibe-Company/companion/commit/ef9f41c8589e382de1db719984931bc4e91aeb11))
* **server:** base new branches on origin/{defaultBranch} instead of stale local ref ([#334](https://github.com/The-Vibe-Company/companion/issues/334)) ([0a736f4](https://github.com/The-Vibe-Company/companion/commit/0a736f4f224db0a79aaca329a70f24f7b7e1b5e7))
* **server:** map container repo root to host path ([#348](https://github.com/The-Vibe-Company/companion/issues/348)) ([c29f967](https://github.com/The-Vibe-Company/companion/commit/c29f9671d4dcdda876a999906f0e6fd63da8bd27))
* **server:** prevent settings undefined overwrite crash ([#327](https://github.com/The-Vibe-Company/companion/issues/327)) ([9173ee2](https://github.com/The-Vibe-Company/companion/commit/9173ee2ed959a6333fb180d3e34f4deaa180c0d9))
* **server:** resolve branch from containerized session git state ([#340](https://github.com/The-Vibe-Company/companion/issues/340)) ([304092d](https://github.com/The-Vibe-Company/companion/commit/304092df1c2e3ce8eceaa3c2c39917beb94b2cdb))
* **server:** support usage limits on Linux and Docker ([#540](https://github.com/The-Vibe-Company/companion/issues/540)) ([70e5d4e](https://github.com/The-Vibe-Company/companion/commit/70e5d4e51ad699a45cae89c1288d7f6101889b17))
* **session:** fetch remote refs before worktree branch creation (THE-218) ([#460](https://github.com/The-Vibe-Company/companion/issues/460)) ([0050884](https://github.com/The-Vibe-Company/companion/commit/0050884dc07c3ec04a373be388e85f1ca28c2b97))
* **settings:** correct Anthropic model ID from claude-sonnet-4.6 to claude-sonnet-4-6 ([#503](https://github.com/The-Vibe-Company/companion/issues/503)) ([186aa77](https://github.com/The-Vibe-Company/companion/commit/186aa77c631a5d0c96ce96d41b7342e28b3b7024))
* **settings:** correct auto-renaming helper copy ([#230](https://github.com/The-Vibe-Company/companion/issues/230)) ([5da1586](https://github.com/The-Vibe-Company/companion/commit/5da15865508e6ae5bbcda45e149f64bc966b141c))
* **settings:** disable auto-deny dangerous tools by default ([#513](https://github.com/The-Vibe-Company/companion/issues/513)) ([4c9be30](https://github.com/The-Vibe-Company/companion/commit/4c9be30104dea84462daca03f52d079d697e2859))
* **settings:** open update overlay on update restart ([#356](https://github.com/The-Vibe-Company/companion/issues/356)) ([2c7989e](https://github.com/The-Vibe-Company/companion/commit/2c7989ee8242c95eebced7cc712a0191271f79e9))
* show pasted images in chat history ([#32](https://github.com/The-Vibe-Company/companion/issues/32)) ([46365be](https://github.com/The-Vibe-Company/companion/commit/46365be45ae8b325100ed296617455c105d4d52e))
* **sidebar:** nest notification toggles behind disclosure ([#207](https://github.com/The-Vibe-Company/companion/issues/207)) ([87e71b8](https://github.com/The-Vibe-Company/companion/commit/87e71b8f5bf3e47c96421bca315ac412934a7dc2))
* **sidebar:** prevent hover overlay and restore archived click ([#370](https://github.com/The-Vibe-Company/companion/issues/370)) ([56abbc1](https://github.com/The-Vibe-Company/companion/commit/56abbc1ca11b5ff34d0a2c1350740d697640b6d9))
* **sidebar:** separate scheduled runs from regular sessions ([#284](https://github.com/The-Vibe-Company/companion/issues/284)) ([cc0f042](https://github.com/The-Vibe-Company/companion/commit/cc0f042472363e40410728c550a7e6e2275ab80b))
* **tailscale:** add operator mode detection + DNS reachability checks ([#483](https://github.com/The-Vibe-Company/companion/issues/483)) ([d7a1460](https://github.com/The-Vibe-Company/companion/commit/d7a1460ac0864c7970970fcfcc0d8c7e1237eff2))
* **task-panel:** enable scrolling for long MCP sections ([#204](https://github.com/The-Vibe-Company/companion/issues/204)) ([b98abbb](https://github.com/The-Vibe-Company/companion/commit/b98abbbea4355c7e91d4dc322e53e638f4e4c542))
* **tests:** stabilize SessionEditorPane refresh assertion ([#466](https://github.com/The-Vibe-Company/companion/issues/466)) ([c244ed8](https://github.com/The-Vibe-Company/companion/commit/c244ed86b5144a8ab1b3729be208fe5ba6278b9f))
* **test:** stabilize system process expansion assertion ([c73da13](https://github.com/The-Vibe-Company/companion/commit/c73da13c8bbac783d5f5292e9ea31dc838dc63f3))
* **topbar:** hide context button on home page ([#317](https://github.com/The-Vibe-Company/companion/issues/317)) ([e5152e5](https://github.com/The-Vibe-Company/companion/commit/e5152e573ffc43ee5ad9aecc7bd76c937dd03d79))
* **topbar:** improve diff badge contrast in dark mode ([#359](https://github.com/The-Vibe-Company/companion/issues/359)) ([a995aa1](https://github.com/The-Vibe-Company/companion/commit/a995aa1568576905c6b6e9702b5b5f5cc3ca4527))
* **topbar:** sample active tab color from underlying surface ([#315](https://github.com/The-Vibe-Company/companion/issues/315)) ([ebce0ec](https://github.com/The-Vibe-Company/companion/commit/ebce0ec12b5280ac46a8b63b4511202801009fcc))
* track all commits in release-please, not just web/ ([#27](https://github.com/The-Vibe-Company/companion/issues/27)) ([d49f649](https://github.com/The-Vibe-Company/companion/commit/d49f64996d02807baf0482ce3c3607ae59f78638))
* **ui:** address review comments - stray 0 render, concurrent progress clearing ([#265](https://github.com/The-Vibe-Company/companion/issues/265)) ([6dfdee0](https://github.com/The-Vibe-Company/companion/commit/6dfdee0dbd25bc896e2c3ef37727021130da1808))
* **ui:** cap textarea height and add overflow scroll for long prompts ([#285](https://github.com/The-Vibe-Company/companion/issues/285)) ([2b26bc7](https://github.com/The-Vibe-Company/companion/commit/2b26bc7b4122d22d29c821d9e1db29cce7dfbc64))
* **ui:** dock session terminal inside workspace and prioritize docker target ([#302](https://github.com/The-Vibe-Company/companion/issues/302)) ([b3f0dd4](https://github.com/The-Vibe-Company/companion/commit/b3f0dd4196af53fd05fd8c432afdc40547a3f2c9))
* **ui:** hide Linear context bar when Linear is not configured ([#339](https://github.com/The-Vibe-Company/companion/issues/339)) ([cd4f55f](https://github.com/The-Vibe-Company/companion/commit/cd4f55f83d9ca166368680c6303c93c3b354f782))
* **ui:** improve thinking, tool results, and question prompts ([#321](https://github.com/The-Vibe-Company/companion/issues/321)) ([5c3dd7c](https://github.com/The-Vibe-Company/companion/commit/5c3dd7c501bc23b52c56fee6d5a3995545f8730b))
* **ui:** keep session action controls visible on mobile ([#247](https://github.com/The-Vibe-Company/companion/issues/247)) ([209ac9a](https://github.com/The-Vibe-Company/companion/commit/209ac9a3f2d5bd99e3e2dbe46dc9eb7b10e40082))
* **ui:** limit auto-approve notifications to one with dismiss button ([#504](https://github.com/The-Vibe-Company/companion/issues/504)) ([6fb15a0](https://github.com/The-Vibe-Company/companion/commit/6fb15a0ebe1790cef1368dc80af0a9eb0da6c7d1))
* **ui:** move terminal, settings, and environments to full pages ([#224](https://github.com/The-Vibe-Company/companion/issues/224)) ([be1de35](https://github.com/The-Vibe-Company/companion/commit/be1de35e816ac782d4ba5c948f0b00abf0641f75))
* **update:** add full-screen overlay with auto-refresh after update ([#349](https://github.com/The-Vibe-Company/companion/issues/349)) ([f988b14](https://github.com/The-Vibe-Company/companion/commit/f988b142ea5458cb6654211a24e7cd02d7ee02da))
* use correct secret name NPM_PUBLISH_TOKEN in publish workflow ([e296ab0](https://github.com/The-Vibe-Company/companion/commit/e296ab0fabd6345b1f21c7094ca1f8d6f6af79cb))
* use correct secret name NPM_PUBLISH_TOKEN in publish workflow ([#26](https://github.com/The-Vibe-Company/companion/issues/26)) ([61eed5a](https://github.com/The-Vibe-Company/companion/commit/61eed5addd6e332fac360d9ae8239f1b0f93868e))
* use random suffixes for worktree branch names ([#88](https://github.com/The-Vibe-Company/companion/issues/88)) ([0b79f9a](https://github.com/The-Vibe-Company/companion/commit/0b79f9af172595cb84810b5d4cd65e0ed9c8e23d))
* **web:** add auth header to UpdateOverlay server poll ([#410](https://github.com/The-Vibe-Company/companion/issues/410)) ([86e26cb](https://github.com/The-Vibe-Company/companion/commit/86e26cb0a3983b5c5c39aa3a60276bdedf17629a))
* **web:** always generate unique branch names for worktrees with forceNew ([#131](https://github.com/The-Vibe-Company/companion/issues/131)) ([cd62d4a](https://github.com/The-Vibe-Company/companion/commit/cd62d4ac8fae0b56cdef0ff850eab4a8c707f99b))
* **web:** broadcast session name update on manual rename ([#427](https://github.com/The-Vibe-Company/companion/issues/427)) ([e3479b8](https://github.com/The-Vibe-Company/companion/commit/e3479b8ca0018014f6bd3121246d047ee292125e))
* **web:** chat scroll and composer visibility in plan mode ([#55](https://github.com/The-Vibe-Company/companion/issues/55)) ([4cff10c](https://github.com/The-Vibe-Company/companion/commit/4cff10cde297b7142c088584b6dd83060902c526))
* **web:** compare file diffs against default branch ([#226](https://github.com/The-Vibe-Company/companion/issues/226)) ([b437d2c](https://github.com/The-Vibe-Company/companion/commit/b437d2c5705ee32cb4e7964dd1d33113d3470f9d))
* **web:** decouple Saved Prompts page from session cwd and add grouped view ([#450](https://github.com/The-Vibe-Company/companion/issues/450)) ([c87cd27](https://github.com/The-Vibe-Company/companion/commit/c87cd2799c341ec44e760721df6a2721f0a3c1d0))
* **web:** deduplicate messages on WebSocket reconnection ([#150](https://github.com/The-Vibe-Company/companion/issues/150)) ([a81bb3d](https://github.com/The-Vibe-Company/companion/commit/a81bb3d878957f1f18234a5f9194d1d8064f795c))
* **web:** default folder picker to home directory instead of server cwd ([#122](https://github.com/The-Vibe-Company/companion/issues/122)) ([7b8a4c7](https://github.com/The-Vibe-Company/companion/commit/7b8a4c71f32c68ffcc907269e88b3711c0d5af7a))
* **web:** enable codex web search when internet toggle is on ([#135](https://github.com/The-Vibe-Company/companion/issues/135)) ([8d9f0b0](https://github.com/The-Vibe-Company/companion/commit/8d9f0b002dcafcfc020862cb107777d75fc2580e))
* **web:** fetch and pull selected branch on session create ([#137](https://github.com/The-Vibe-Company/companion/issues/137)) ([9cdbbe1](https://github.com/The-Vibe-Company/companion/commit/9cdbbe1e151f024bd41f60e20c60e2f092ba7014))
* **web:** fix Codex approval policy and Composer mode labels ([#106](https://github.com/The-Vibe-Company/companion/issues/106)) ([fd5c2f1](https://github.com/The-Vibe-Company/companion/commit/fd5c2f15b144eb2ae9ec809fdb6ee19e797dc15a))
* **web:** fix Codex session reconnection Transport closed errors ([#431](https://github.com/The-Vibe-Company/companion/issues/431)) ([c559f79](https://github.com/The-Vibe-Company/companion/commit/c559f7910c4d18b83b343af99ef7c932e66cce66))
* **web:** fix plan display colors broken in light mode ([#417](https://github.com/The-Vibe-Company/companion/issues/417)) ([90f6e81](https://github.com/The-Vibe-Company/companion/commit/90f6e8182af098027610bc89481bb7c87c0038f3))
* **web:** fix session auto-rename and add blur-to-focus animation ([#86](https://github.com/The-Vibe-Company/companion/issues/86)) ([6d3c91f](https://github.com/The-Vibe-Company/companion/commit/6d3c91f73a65054e2c15727e90ca554af70eed28))
* **web:** fix WritableStream locked race condition in Codex adapter ([b43569d](https://github.com/The-Vibe-Company/companion/commit/b43569dbb3d154a303d60ec6bc2007b5a7bcedea))
* **web:** flush pending messages when attaching Codex adapter ([#433](https://github.com/The-Vibe-Company/companion/issues/433)) ([86a25ff](https://github.com/The-Vibe-Company/companion/commit/86a25ffde7ce7c8672367607352508bcc222b08a))
* **web:** handle Codex ExitPlanMode as dedicated permission request ([#430](https://github.com/The-Vibe-Company/companion/issues/430)) ([bde2d11](https://github.com/The-Vibe-Company/companion/commit/bde2d11b5234faa9f6889d78133ef3dc2ae182ad))
* **web:** improve light mode contrast ([#89](https://github.com/The-Vibe-Company/companion/issues/89)) ([7ac7886](https://github.com/The-Vibe-Company/companion/commit/7ac7886fc6305e3ec45698a1c7c91b72a91c7c44))
* **web:** improve responsive design across all components ([#85](https://github.com/The-Vibe-Company/companion/issues/85)) ([0750fbb](https://github.com/The-Vibe-Company/companion/commit/0750fbbbe456d79bc104fdbdaf8f08e8795a3b62))
* **web:** isolate worktree sessions with proper branch-tracking ([#74](https://github.com/The-Vibe-Company/companion/issues/74)) ([764d7a7](https://github.com/The-Vibe-Company/companion/commit/764d7a7f5391a686408a8542421f771da341d5db))
* **web:** polyfill localStorage for Node.js 22+ ([#149](https://github.com/The-Vibe-Company/companion/issues/149)) ([602c684](https://github.com/The-Vibe-Company/companion/commit/602c6841f03677ec3f419860469e39b791968de6))
* **web:** prevent Codex Docker sessions from becoming zombie/unreachable ([#449](https://github.com/The-Vibe-Company/companion/issues/449)) ([db947f5](https://github.com/The-Vibe-Company/companion/commit/db947f57989d676e1b40f44a7c7014cffb5fed19))
* **web:** prevent horizontal scroll on Android Chrome ([#443](https://github.com/The-Vibe-Company/companion/issues/443)) ([cc4743c](https://github.com/The-Vibe-Company/companion/commit/cc4743ce3112f0e523e7dd688a7ec8a008f73e57))
* **web:** prevent iOS auto-zoom on mobile input focus ([#102](https://github.com/The-Vibe-Company/companion/issues/102)) ([18ee23f](https://github.com/The-Vibe-Company/companion/commit/18ee23f6f1674fbcf5e1be25f8c4e23510bc12b5))
* **web:** prevent mobile keyboard layout shift and iOS zoom on branch selector ([#159](https://github.com/The-Vibe-Company/companion/issues/159)) ([4276afd](https://github.com/The-Vibe-Company/companion/commit/4276afd4390808d9d040555652c80bd1461c45b7))
* **web:** refresh git branch tracking after session start ([#195](https://github.com/The-Vibe-Company/companion/issues/195)) ([c3cb47b](https://github.com/The-Vibe-Company/companion/commit/c3cb47b56257b866b76abbb66709694cb26e0925))
* **web:** resolve [object Object] display for Codex file edit results ([#133](https://github.com/The-Vibe-Company/companion/issues/133)) ([9cc21a7](https://github.com/The-Vibe-Company/companion/commit/9cc21a78064cf07bb90174dd87bbfbd367516c90))
* **web:** resolve original repo root for worktree sessions in sidebar grouping ([#120](https://github.com/The-Vibe-Company/companion/issues/120)) ([8925ac9](https://github.com/The-Vibe-Company/companion/commit/8925ac9f540b3cd2520268539d21b0267b2dadb1))
* **web:** send full Linear ticket description in session prompt ([#435](https://github.com/The-Vibe-Company/companion/issues/435)) ([bd9745a](https://github.com/The-Vibe-Company/companion/commit/bd9745a81b43fccb843a32d9a842e6c04e7fb8b5))
* **web:** session reconnection with auto-relaunch and persist ([#49](https://github.com/The-Vibe-Company/companion/issues/49)) ([f58e542](https://github.com/The-Vibe-Company/companion/commit/f58e5428847a342069e6790fa7d70f190bc5f396))
* **web:** stable session ordering — sort by creation date only ([#173](https://github.com/The-Vibe-Company/companion/issues/173)) ([05c3a06](https://github.com/The-Vibe-Company/companion/commit/05c3a0652b823c5ca20b233be164a899f9920caf))
* **web:** unset CLAUDECODE env var to prevent CLI nesting guard rejec… ([#181](https://github.com/The-Vibe-Company/companion/issues/181)) ([75e264a](https://github.com/The-Vibe-Company/companion/commit/75e264a0be975dadbf3d56e64b990e0e07b12777))
* **web:** use --resume on CLI relaunch to restore conversation context ([#46](https://github.com/The-Vibe-Company/companion/issues/46)) ([3e2b5bd](https://github.com/The-Vibe-Company/companion/commit/3e2b5bdd39bd265ca5675784227a9f1b4f2a8aa3))
* **windows:** add platform guards and prefer where over which ([#512](https://github.com/The-Vibe-Company/companion/issues/512)) ([08464f5](https://github.com/The-Vibe-Company/companion/commit/08464f5e2b82153a4218ebbad10f4efdf3f0c81a))
* **ws:** add durable replay cursors and idempotent message handling ([#232](https://github.com/The-Vibe-Company/companion/issues/232)) ([fba76e7](https://github.com/The-Vibe-Company/companion/commit/fba76e730ea5398a2df9dbda2167c32f49c7668f))
* **ws:** address greptile reconnect race feedback ([#549](https://github.com/The-Vibe-Company/companion/issues/549)) ([ea76aab](https://github.com/The-Vibe-Company/companion/commit/ea76aabb8a848068f6cfba3a5993a12bbf980079))
* **ws:** address greptile reconnect race feedback ([#551](https://github.com/The-Vibe-Company/companion/issues/551)) ([d77d0ff](https://github.com/The-Vibe-Company/companion/commit/d77d0ff18ea955faa7add952a27bd687cea0e0d1))
* **ws:** reconnect current session after visibility restore ([#547](https://github.com/The-Vibe-Company/companion/issues/547)) ([0cc1cc6](https://github.com/The-Vibe-Company/companion/commit/0cc1cc6bf46f5eda5ebd25d4e9511ad255024ede))


### Reverts

* **plugins:** remove event-driven plugin runtime ([#260](https://github.com/The-Vibe-Company/companion/issues/260)) ([ea8011a](https://github.com/The-Vibe-Company/companion/commit/ea8011a714b9bdac096eb7bce8a6eca9b71e0eb1))


### Code Refactoring

* **agents:** remove Vercel Chat SDK entirely, keep webhooks + Linear Agent SDK ([#493](https://github.com/The-Vibe-Company/companion/issues/493)) ([64a39f6](https://github.com/The-Vibe-Company/companion/commit/64a39f6d01746fa3894b062e5a23d154f7e668bb))
* **assistant:** remove Companion assistant feature ([#305](https://github.com/The-Vibe-Company/companion/issues/305)) ([7888288](https://github.com/The-Vibe-Company/companion/commit/7888288fb1515dd97c8db807e4d5e763ab087bd3))
* **frontend:** stabilize frontend with dead code removal, memory leak fixes, and component extraction ([#375](https://github.com/The-Vibe-Company/companion/issues/375)) ([b232a2e](https://github.com/The-Vibe-Company/companion/commit/b232a2e709ae71d0109fdcf8dfe0d7d51c202a83))
* improve type safety by fixing CLIMessage discriminated union ([#83](https://github.com/The-Vibe-Company/companion/issues/83)) ([2f922ef](https://github.com/The-Vibe-Company/companion/commit/2f922efb012b52bf6c7f49c7e6a193b3bc609e0d))
* rebrand the-vibe-companion to the-companion ([#162](https://github.com/The-Vibe-Company/companion/issues/162)) ([1bd18f1](https://github.com/The-Vibe-Company/companion/commit/1bd18f155aa3cd3079c0971ba980a1e6f154fb70))
* **server:** decompose ws-bridge into event pipeline ([#535](https://github.com/The-Vibe-Company/companion/issues/535)) ([5059845](https://github.com/The-Vibe-Company/companion/commit/5059845e73f9c2bff63ac9c4c8358fbccc5be06e))
* **server:** extract SessionOrchestrator for unified session lifecycle ([#533](https://github.com/The-Vibe-Company/companion/issues/533)) ([945b596](https://github.com/The-Vibe-Company/companion/commit/945b596423695c13e15d9fd0ff117a25d43a69a1))
* **server:** introduce unified IBackendAdapter for Claude & Codex ([#543](https://github.com/The-Vibe-Company/companion/issues/543)) ([18337b8](https://github.com/The-Vibe-Company/companion/commit/18337b824b8d1465eb7fca67c9002729dee764bb))
* **server:** modularize routes and ws bridge architecture ([#379](https://github.com/The-Vibe-Company/companion/issues/379)) ([3043e1b](https://github.com/The-Vibe-Company/companion/commit/3043e1bbffac5bc02c8a25dbdeba1e4f31177a65))
* **store:** migrate frontend store to domain-based slice architecture ([#534](https://github.com/The-Vibe-Company/companion/issues/534)) ([08739a8](https://github.com/The-Vibe-Company/companion/commit/08739a8df1593c553ae958727d81a7df92acd43e))
* **ui:** redesign sidebar session list for better visual hierarchy ([#539](https://github.com/The-Vibe-Company/companion/issues/539)) ([728702e](https://github.com/The-Vibe-Company/companion/commit/728702ec791aa3ff0d0b14879a3b68c8c952144d))

## [0.86.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.85.0...the-companion-v0.86.0) (2026-03-15)


### Features

* **folder-picker:** redesign with accessibility, keyboard nav, breadcrumbs, and search ([#568](https://github.com/The-Vibe-Company/companion/issues/568)) ([2d76819](https://github.com/The-Vibe-Company/companion/commit/2d768195b60fead3853e02dd3c160987975e42dc))


### Bug Fixes

* **codex:** harden connection resilience and error recovery ([#569](https://github.com/The-Vibe-Company/companion/issues/569)) ([b71281e](https://github.com/The-Vibe-Company/companion/commit/b71281e4ded9bc62be52c57b4bc8497a92fc10cc))

## [0.85.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.84.4...the-companion-v0.85.0) (2026-03-15)


### Features

* **home:** redesign HomePage selectors into grouped sections ([#566](https://github.com/The-Vibe-Company/companion/issues/566)) ([6c5d255](https://github.com/The-Vibe-Company/companion/commit/6c5d255cfc860f2cb4c8c66357afec34ea3b2f3d))


### Bug Fixes

* **codex:** prevent double disconnect callback and increase reconnect retries ([#567](https://github.com/The-Vibe-Company/companion/issues/567)) ([1dbc219](https://github.com/The-Vibe-Company/companion/commit/1dbc219a66f9ec85398c9efcaf5bc7b448bc4942))
* **codex:** resolve WebSocket reconnect and message sync issues ([#564](https://github.com/The-Vibe-Company/companion/issues/564)) ([f1e0041](https://github.com/The-Vibe-Company/companion/commit/f1e0041fea0502c8679f320ab0d8adb186c8c35e))
* **test:** stabilize system process expansion assertion ([c73da13](https://github.com/The-Vibe-Company/companion/commit/c73da13c8bbac783d5f5292e9ea31dc838dc63f3))

## [0.84.4](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.84.3...the-companion-v0.84.4) (2026-03-15)


### Bug Fixes

* **codex:** resolve four stability issues breaking Codex sessions ([#562](https://github.com/The-Vibe-Company/companion/issues/562)) ([a978ab1](https://github.com/The-Vibe-Company/companion/commit/a978ab11269a01ef45d70204729aac526c212c6e))

## [0.84.3](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.84.2...the-companion-v0.84.3) (2026-03-15)


### Bug Fixes

* **protocol:** surface backend protocol drift early ([#559](https://github.com/The-Vibe-Company/companion/issues/559)) ([dc43fb9](https://github.com/The-Vibe-Company/companion/commit/dc43fb9ad285dba8a1e13f1f56566d32690a5f96))

## [0.84.2](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.84.1...the-companion-v0.84.2) (2026-03-15)


### Bug Fixes

* **codex:** harden reconnect message delivery and ws port allocation ([#557](https://github.com/The-Vibe-Company/companion/issues/557)) ([de9d3f5](https://github.com/The-Vibe-Company/companion/commit/de9d3f5f4a3a17f02cd8eb3d6969d706de50933c))

## [0.84.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.84.0...the-companion-v0.84.1) (2026-03-15)


### Bug Fixes

* **ws:** address greptile reconnect race feedback ([#551](https://github.com/The-Vibe-Company/companion/issues/551)) ([d77d0ff](https://github.com/The-Vibe-Company/companion/commit/d77d0ff18ea955faa7add952a27bd687cea0e0d1))

## [0.84.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.83.0...the-companion-v0.84.0) (2026-03-15)


### Features

* **server:** add log file persistence with automatic rotation ([#554](https://github.com/The-Vibe-Company/companion/issues/554)) ([52d1cc0](https://github.com/The-Vibe-Company/companion/commit/52d1cc036561e6a9b4c9044f6391293c2c43b0c4))

## [0.83.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.82.2...the-companion-v0.83.0) (2026-03-15)


### Features

* **server:** add runtime observability and reliability metrics ([#550](https://github.com/The-Vibe-Company/companion/issues/550)) ([4fdadd3](https://github.com/The-Vibe-Company/companion/commit/4fdadd3013503a882482c0c16e7f82008201cf0b))

## [0.82.2](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.82.1...the-companion-v0.82.2) (2026-03-15)


### Bug Fixes

* **ws:** address greptile reconnect race feedback ([#549](https://github.com/The-Vibe-Company/companion/issues/549)) ([ea76aab](https://github.com/The-Vibe-Company/companion/commit/ea76aabb8a848068f6cfba3a5993a12bbf980079))

## [0.82.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.82.0...the-companion-v0.82.1) (2026-03-15)


### Bug Fixes

* **ws:** reconnect current session after visibility restore ([#547](https://github.com/The-Vibe-Company/companion/issues/547)) ([0cc1cc6](https://github.com/The-Vibe-Company/companion/commit/0cc1cc6bf46f5eda5ebd25d4e9511ad255024ede))


### Code Refactoring

* **server:** introduce unified IBackendAdapter for Claude & Codex ([#543](https://github.com/The-Vibe-Company/companion/issues/543)) ([18337b8](https://github.com/The-Vibe-Company/companion/commit/18337b824b8d1465eb7fca67c9002729dee764bb))

## [0.82.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.81.1...the-companion-v0.82.0) (2026-03-14)


### Features

* **server:** formalize session state machine and transitions ([#541](https://github.com/The-Vibe-Company/companion/issues/541)) ([0cc85c1](https://github.com/The-Vibe-Company/companion/commit/0cc85c1703220d949ce0ca6f8f56d876ed59387d))

## [0.81.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.81.0...the-companion-v0.81.1) (2026-03-14)


### Bug Fixes

* **server:** support usage limits on Linux and Docker ([#540](https://github.com/The-Vibe-Company/companion/issues/540)) ([70e5d4e](https://github.com/The-Vibe-Company/companion/commit/70e5d4e51ad699a45cae89c1288d7f6101889b17))


### Code Refactoring

* **ui:** redesign sidebar session list for better visual hierarchy ([#539](https://github.com/The-Vibe-Company/companion/issues/539)) ([728702e](https://github.com/The-Vibe-Company/companion/commit/728702ec791aa3ff0d0b14879a3b68c8c952144d))

## [0.81.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.80.1...the-companion-v0.81.0) (2026-03-14)


### Features

* **server:** implement typed internal event bus ([#536](https://github.com/The-Vibe-Company/companion/issues/536)) ([d8fa90b](https://github.com/The-Vibe-Company/companion/commit/d8fa90b7a38892267f1676187dece78ee272d308))
* **skills:** add new skills for design enhancement and adaptation ([a1643c4](https://github.com/The-Vibe-Company/companion/commit/a1643c4d4713168375c4dc4360be91d3903766ad))

## [0.80.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.80.0...the-companion-v0.80.1) (2026-03-14)


### Code Refactoring

* **server:** decompose ws-bridge into event pipeline ([#535](https://github.com/The-Vibe-Company/companion/issues/535)) ([5059845](https://github.com/The-Vibe-Company/companion/commit/5059845e73f9c2bff63ac9c4c8358fbccc5be06e))
* **server:** extract SessionOrchestrator for unified session lifecycle ([#533](https://github.com/The-Vibe-Company/companion/issues/533)) ([945b596](https://github.com/The-Vibe-Company/companion/commit/945b596423695c13e15d9fd0ff117a25d43a69a1))
* **store:** migrate frontend store to domain-based slice architecture ([#534](https://github.com/The-Vibe-Company/companion/issues/534)) ([08739a8](https://github.com/The-Vibe-Company/companion/commit/08739a8df1593c553ae958727d81a7df92acd43e))

## [0.80.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.79.0...the-companion-v0.80.0) (2026-03-14)


### Features

* **linear:** add guided Linear Agent setup wizard ([#522](https://github.com/The-Vibe-Company/companion/issues/522)) ([0bf218d](https://github.com/The-Vibe-Company/companion/commit/0bf218de9fd078c5fc190224b0f620392fe71759))
* **platform:** add hetzner provider and instance scaling ([#525](https://github.com/The-Vibe-Company/companion/issues/525)) ([4618efa](https://github.com/The-Vibe-Company/companion/commit/4618efad9fe4cf4dae634773784fe76460aa639a))


### Bug Fixes

* **codex:** handle WS reconnection and idle kill for Codex sessions ([#530](https://github.com/The-Vibe-Company/companion/issues/530)) ([f26a6b8](https://github.com/The-Vibe-Company/companion/commit/f26a6b809d4671ec1dd2716e312a007ec0da83cd))

## [0.79.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.78.0...the-companion-v0.79.0) (2026-03-13)


### Features

* **update:** add Docker image update dialog after app update ([#526](https://github.com/The-Vibe-Company/companion/issues/526)) ([7b18479](https://github.com/The-Vibe-Company/companion/commit/7b184796a2b33113fa0fe159e1a96e6de36673f0))

## [0.78.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.77.0...the-companion-v0.78.0) (2026-03-13)


### Features

* **sandbox:** add init script testing and remove Dockerfile support ([#520](https://github.com/The-Vibe-Company/companion/issues/520)) ([39dc238](https://github.com/The-Vibe-Company/companion/commit/39dc238da6a4922e39bce5f1c71064f37c1c5a08))


### Bug Fixes

* **codex:** fall back to thread/start when thread/resume fails on session restart ([#524](https://github.com/The-Vibe-Company/companion/issues/524)) ([36e4179](https://github.com/The-Vibe-Company/companion/commit/36e41794e8aef968786021a03e688802710c5e51))

## [0.77.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.76.0...the-companion-v0.77.0) (2026-03-13)


### Features

* **browser:** add browser preview tab with dual-mode support (container VNC + host proxy) ([#508](https://github.com/The-Vibe-Company/companion/issues/508)) ([4a30f96](https://github.com/The-Vibe-Company/companion/commit/4a30f9699d7ccfa749a1c0cf0477dbc2b433b21f))
* **platform:** non-blocking instance creation with SSE streaming ([#518](https://github.com/The-Vibe-Company/companion/issues/518)) ([5972d60](https://github.com/The-Vibe-Company/companion/commit/5972d60954e1f34b010811e2d47caafa02557d84))
* **sandbox:** enable sandbox system for Codex backend ([#521](https://github.com/The-Vibe-Company/companion/issues/521)) ([ea856b1](https://github.com/The-Vibe-Company/companion/commit/ea856b1668e4132e2aacbcf30e3ef43b61011f61))

## [0.76.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.75.2...the-companion-v0.76.0) (2026-03-13)


### Features

* **platform:** add Companion Cloud managed platform foundation ([#401](https://github.com/The-Vibe-Company/companion/issues/401)) ([cdd6a0c](https://github.com/The-Vibe-Company/companion/commit/cdd6a0c1df616ffd16439339b0be745c812ad16a))
* **sandbox:** separate sandbox from environment management ([#516](https://github.com/The-Vibe-Company/companion/issues/516)) ([d38dcc3](https://github.com/The-Vibe-Company/companion/commit/d38dcc34623048fdf881584691f9dabfad025d0d))

## [0.75.2](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.75.1...the-companion-v0.75.2) (2026-03-12)


### Bug Fixes

* **codex:** increase WS timeouts and auto-relaunch on RPC timeout ([#514](https://github.com/The-Vibe-Company/companion/issues/514)) ([2fcccf3](https://github.com/The-Vibe-Company/companion/commit/2fcccf39d72a59bc674b41e7d912297c3afce4eb))
* **settings:** disable auto-deny dangerous tools by default ([#513](https://github.com/The-Vibe-Company/companion/issues/513)) ([4c9be30](https://github.com/The-Vibe-Company/companion/commit/4c9be30104dea84462daca03f52d079d697e2859))

## [0.75.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.75.0...the-companion-v0.75.1) (2026-03-12)


### Bug Fixes

* add Windows compatibility for binary resolution and process spawning ([#510](https://github.com/The-Vibe-Company/companion/issues/510)) ([79573af](https://github.com/The-Vibe-Company/companion/commit/79573af1243a74586f56b1cc5fd4558f76c2c69e))
* **windows:** add platform guards and prefer where over which ([#512](https://github.com/The-Vibe-Company/companion/issues/512)) ([08464f5](https://github.com/The-Vibe-Company/companion/commit/08464f5e2b82153a4218ebbad10f4efdf3f0c81a))

## [0.75.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.74.0...the-companion-v0.75.0) (2026-03-11)


### Features

* **browser:** add browser preview for containerized sessions ([#505](https://github.com/The-Vibe-Company/companion/issues/505)) ([2e61e76](https://github.com/The-Vibe-Company/companion/commit/2e61e768ec3a99dea37212fe39bff3681ededdc9))

## [0.74.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.73.0...the-companion-v0.74.0) (2026-03-10)


### Features

* **composer:** pre-populate slash commands and skills on session creation ([#500](https://github.com/The-Vibe-Company/companion/issues/500)) ([79b4664](https://github.com/The-Vibe-Company/companion/commit/79b466417631ab9f345e05d6d3d55d1786cdf398))


### Bug Fixes

* prevent WebSocket connection cycling and output replay ([#494](https://github.com/The-Vibe-Company/companion/issues/494)) ([91e2a22](https://github.com/The-Vibe-Company/companion/commit/91e2a22c039973e63031ebc8dcbdd92323254d8a))
* **settings:** correct Anthropic model ID from claude-sonnet-4.6 to claude-sonnet-4-6 ([#503](https://github.com/The-Vibe-Company/companion/issues/503)) ([186aa77](https://github.com/The-Vibe-Company/companion/commit/186aa77c631a5d0c96ce96d41b7342e28b3b7024))
* **ui:** limit auto-approve notifications to one with dismiss button ([#504](https://github.com/The-Vibe-Company/companion/issues/504)) ([6fb15a0](https://github.com/The-Vibe-Company/companion/commit/6fb15a0ebe1790cef1368dc80af0a9eb0da6c7d1))

## [0.73.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.72.0...the-companion-v0.73.0) (2026-03-10)


### Features

* **agents:** add Linear Agent Interaction SDK integration ([#486](https://github.com/The-Vibe-Company/companion/issues/486)) ([64b838d](https://github.com/The-Vibe-Company/companion/commit/64b838de84c4c5b21ee4b43d6853f36975a6923b))
* **agents:** add per-agent chat platform credentials ([#477](https://github.com/The-Vibe-Company/companion/issues/477)) ([afb9557](https://github.com/The-Vibe-Company/companion/commit/afb95575615516600a284666f6f55c5c121e9650))
* **docker:** add Cubic CLI to the-companion image ([#499](https://github.com/The-Vibe-Company/companion/issues/499)) ([2b45aaa](https://github.com/The-Vibe-Company/companion/commit/2b45aaa2790e41cff2c940adb26106ddf06729ef))
* **integrations:** add Tailscale Funnel integration for one-click HTTPS ([#482](https://github.com/The-Vibe-Company/companion/issues/482)) ([a79f1fd](https://github.com/The-Vibe-Company/companion/commit/a79f1fd4f45dad176a2f718029e4c6625cdd7f02))
* **linear:** inject Linear context into CLI system prompt ([#497](https://github.com/The-Vibe-Company/companion/issues/497)) ([db0ae68](https://github.com/The-Vibe-Company/companion/commit/db0ae6843da948273844acb2f7f9adafa05a42a3))
* **linear:** support multiple Linear connections with API key injection ([#496](https://github.com/The-Vibe-Company/companion/issues/496)) ([3c76a4b](https://github.com/The-Vibe-Company/companion/commit/3c76a4b8331f1519be1abb34476e53186dd57b48))
* **settings:** add public URL config + guided Linear webhook setup ([#478](https://github.com/The-Vibe-Company/companion/issues/478)) ([18f08d3](https://github.com/The-Vibe-Company/companion/commit/18f08d35ea412c5a81f0918197ea23a90f485a97))


### Bug Fixes

* **agents:** make webhook secret field editable for Linear/GitHub ([#485](https://github.com/The-Vibe-Company/companion/issues/485)) ([b3460db](https://github.com/The-Vibe-Company/companion/commit/b3460db75b5bec4ea116f41ea83e710c79566751))
* **codex:** auto-relaunch session when transport drops with browsers connected ([#484](https://github.com/The-Vibe-Company/companion/issues/484)) ([c0ec63b](https://github.com/The-Vibe-Company/companion/commit/c0ec63be8e9e1814e33eef2fc9b58da1b09e06b7))
* **linear:** refresh OAuth configured state after saving credentials ([#495](https://github.com/The-Vibe-Company/companion/issues/495)) ([db5998a](https://github.com/The-Vibe-Company/companion/commit/db5998a2752f0188432d4c726dc8d1fbc8768cca))
* **linear:** thread connectionId through CreateIssueModal for multi-connection support ([#498](https://github.com/The-Vibe-Company/companion/issues/498)) ([ccb8881](https://github.com/The-Vibe-Company/companion/commit/ccb8881066bafe9664f7cf3822f528d840499df1))
* **tailscale:** add operator mode detection + DNS reachability checks ([#483](https://github.com/The-Vibe-Company/companion/issues/483)) ([d7a1460](https://github.com/The-Vibe-Company/companion/commit/d7a1460ac0864c7970970fcfcc0d8c7e1237eff2))
* **web:** prevent horizontal scroll on Android Chrome ([#443](https://github.com/The-Vibe-Company/companion/issues/443)) ([cc4743c](https://github.com/The-Vibe-Company/companion/commit/cc4743ce3112f0e523e7dd688a7ec8a008f73e57))

## [0.72.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.71.0...the-companion-v0.72.0) (2026-03-04)


### Features

* **agents:** add conversational chat SDK, cloud relay, and runs view ([#471](https://github.com/The-Vibe-Company/companion/issues/471)) ([e8420c8](https://github.com/The-Vibe-Company/companion/commit/e8420c824cc07b8bb374ec15b6b01653e94daef6))
* Development environment setup ([#472](https://github.com/The-Vibe-Company/companion/issues/472)) ([99fed7c](https://github.com/The-Vibe-Company/companion/commit/99fed7c1e35315e9bcec79ebd937010019796e20))
* Menu esthétique ergonomie ([#474](https://github.com/The-Vibe-Company/companion/issues/474)) ([033a854](https://github.com/The-Vibe-Company/companion/commit/033a8547d18bee4fd12b71fadb9322a1f445ef9c))

## [0.71.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.70.0...the-companion-v0.71.0) (2026-03-04)


### Features

* **sidebar:** add external links to docs, GitHub, and website ([#468](https://github.com/The-Vibe-Company/companion/issues/468)) ([6fe561e](https://github.com/The-Vibe-Company/companion/commit/6fe561e83fbdd90359bee7bf76587256b35d0704))
* **sidebar:** redesign footer nav from grid to vertical list ([#470](https://github.com/The-Vibe-Company/companion/issues/470)) ([8fdd9f6](https://github.com/The-Vibe-Company/companion/commit/8fdd9f6b1b91e5cb311abfd46ee122358c2cd553))

## [0.70.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.69.0...the-companion-v0.70.0) (2026-03-03)


### Features

* **ui:** add compacting context indicator in message feed ([#462](https://github.com/The-Vibe-Company/companion/issues/462)) ([9bfab3c](https://github.com/The-Vibe-Company/companion/commit/9bfab3c8786d0273da0bb247c3f6bcd71028608c))


### Bug Fixes

* **tests:** stabilize SessionEditorPane refresh assertion ([#466](https://github.com/The-Vibe-Company/companion/issues/466)) ([c244ed8](https://github.com/The-Vibe-Company/companion/commit/c244ed86b5144a8ab1b3729be208fe5ba6278b9f))

## [0.69.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.68.1...the-companion-v0.69.0) (2026-03-01)


### Features

* **ai-validator:** add actionable error reasons for AI validation failures ([#457](https://github.com/The-Vibe-Company/companion/issues/457)) ([ab5455e](https://github.com/The-Vibe-Company/companion/commit/ab5455e33d7c148a62e8abb81c31306b4ed3d50f))


### Bug Fixes

* **session:** fetch remote refs before worktree branch creation (THE-218) ([#460](https://github.com/The-Vibe-Company/companion/issues/460)) ([0050884](https://github.com/The-Vibe-Company/companion/commit/0050884dc07c3ec04a373be388e85f1ca28c2b97))

## [0.68.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.68.0...the-companion-v0.68.1) (2026-03-01)


### Bug Fixes

* **ci:** use patch-core bump for preview npm versions (THE-216) ([#456](https://github.com/The-Vibe-Company/companion/issues/456)) ([c3c1115](https://github.com/The-Vibe-Company/companion/commit/c3c11156b33e2a5549293365d32107ccf93c8d51))

## [0.68.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.67.0...the-companion-v0.68.0) (2026-02-28)


### Features

* **web:** add Docker Builder page and refactor Environment UI ([#454](https://github.com/The-Vibe-Company/companion/issues/454)) ([c97dc9e](https://github.com/The-Vibe-Company/companion/commit/c97dc9e52a49528b5e7a64bbf518c33f630d2853))


### Bug Fixes

* **docs:** update mintlify docs.json schema ([265c89e](https://github.com/The-Vibe-Company/companion/commit/265c89eb3480974458dc7e0ad135a1fbb5b306b3))

## [0.67.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.66.0...the-companion-v0.67.0) (2026-02-28)


### Features

* **multi-agent:** enable codex by default and improve subagent UI ([#444](https://github.com/The-Vibe-Company/companion/issues/444)) ([973ca5f](https://github.com/The-Vibe-Company/companion/commit/973ca5facc9f9c1b36b3b48f0d7183c8fa54da47))
* **web:** add prerelease update channel and preview CI pipeline ([#451](https://github.com/The-Vibe-Company/companion/issues/451)) ([6799c6f](https://github.com/The-Vibe-Company/companion/commit/6799c6f46124ff2da61d7612f344fbd23da9ec69))
* **web:** make saved prompts targetable by project scope or global ([#448](https://github.com/The-Vibe-Company/companion/issues/448)) ([805eb73](https://github.com/The-Vibe-Company/companion/commit/805eb73c7f3138a6feb5ad33a485dc60d9364a0a))


### Bug Fixes

* **ci:** use bun run test instead of bun test in preview workflow ([#452](https://github.com/The-Vibe-Company/companion/issues/452)) ([f2e2f10](https://github.com/The-Vibe-Company/companion/commit/f2e2f10b7f74c9fb3126c9c9d2be1c74b43a3bf9))
* **codex:** preserve parent id in task tool-use backfill ([#447](https://github.com/The-Vibe-Company/companion/issues/447)) ([a208ee4](https://github.com/The-Vibe-Company/companion/commit/a208ee42e09209866be39940c6fb2d480d9ecc5a))
* **web:** decouple Saved Prompts page from session cwd and add grouped view ([#450](https://github.com/The-Vibe-Company/companion/issues/450)) ([c87cd27](https://github.com/The-Vibe-Company/companion/commit/c87cd2799c341ec44e760721df6a2721f0a3c1d0))
* **web:** prevent Codex Docker sessions from becoming zombie/unreachable ([#449](https://github.com/The-Vibe-Company/companion/issues/449)) ([db947f5](https://github.com/The-Vibe-Company/companion/commit/db947f57989d676e1b40f44a7c7014cffb5fed19))

## [0.66.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.65.0...the-companion-v0.66.0) (2026-02-28)


### Features

* **web:** prompt to transition Linear issue status on session archive ([#441](https://github.com/The-Vibe-Company/companion/issues/441)) ([e8ed5bd](https://github.com/The-Vibe-Company/companion/commit/e8ed5bd4a3b30f20dcd7e10d64f834752bed8b37))

## [0.65.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.64.3...the-companion-v0.65.0) (2026-02-27)


### Features

* **web:** replace OpenRouter by Anthropic for AI features ([#439](https://github.com/The-Vibe-Company/companion/issues/439)) ([40d794c](https://github.com/The-Vibe-Company/companion/commit/40d794c24f90cd31628a362c960ad135877326e9))

## [0.64.3](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.64.2...the-companion-v0.64.3) (2026-02-27)


### Bug Fixes

* **web:** send full Linear ticket description in session prompt ([#435](https://github.com/The-Vibe-Company/companion/issues/435)) ([bd9745a](https://github.com/The-Vibe-Company/companion/commit/bd9745a81b43fccb843a32d9a842e6c04e7fb8b5))

## [0.64.2](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.64.1...the-companion-v0.64.2) (2026-02-27)


### Bug Fixes

* **web:** flush pending messages when attaching Codex adapter ([#433](https://github.com/The-Vibe-Company/companion/issues/433)) ([86a25ff](https://github.com/The-Vibe-Company/companion/commit/86a25ffde7ce7c8672367607352508bcc222b08a))

## [0.64.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.64.0...the-companion-v0.64.1) (2026-02-26)


### Bug Fixes

* **web:** fix Codex session reconnection Transport closed errors ([#431](https://github.com/The-Vibe-Company/companion/issues/431)) ([c559f79](https://github.com/The-Vibe-Company/companion/commit/c559f7910c4d18b83b343af99ef7c932e66cce66))

## [0.64.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.63.0...the-companion-v0.64.0) (2026-02-26)


### Features

* **web:** increase recorder max lines from 100k to 1M ([#426](https://github.com/The-Vibe-Company/companion/issues/426)) ([cf7a70b](https://github.com/The-Vibe-Company/companion/commit/cf7a70bf107722c48c784d8ca829196171ef27e3))
* **web:** make AI validation configurable per session ([#428](https://github.com/The-Vibe-Company/companion/issues/428)) ([bfec31a](https://github.com/The-Vibe-Company/companion/commit/bfec31a29e15441e1e3c251752d4570b6950692f))


### Bug Fixes

* **web:** broadcast session name update on manual rename ([#427](https://github.com/The-Vibe-Company/companion/issues/427)) ([e3479b8](https://github.com/The-Vibe-Company/companion/commit/e3479b8ca0018014f6bd3121246d047ee292125e))
* **web:** handle Codex ExitPlanMode as dedicated permission request ([#430](https://github.com/The-Vibe-Company/companion/issues/430)) ([bde2d11](https://github.com/The-Vibe-Company/companion/commit/bde2d11b5234faa9f6889d78133ef3dc2ae182ad))

## [0.63.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.62.0...the-companion-v0.63.0) (2026-02-26)


### Features

* **web:** add create Linear issue button in context section ([#421](https://github.com/The-Vibe-Company/companion/issues/421)) ([22e658c](https://github.com/The-Vibe-Company/companion/commit/22e658c1c0c533a058887d12ebefbbee68e10d3c))
* **web:** move git fetch/checkout/pull inside Docker container ([#422](https://github.com/The-Vibe-Company/companion/issues/422)) ([02b22fa](https://github.com/The-Vibe-Company/companion/commit/02b22fa57dab59d95bf3a812c6800a1cdd121975))
* **web:** move git fetch/checkout/pull inside Docker container ([#424](https://github.com/The-Vibe-Company/companion/issues/424)) ([8559dcf](https://github.com/The-Vibe-Company/companion/commit/8559dcf49a23d1969b17907f33c4ffcf91205f63))

## [0.62.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.61.2...the-companion-v0.62.0) (2026-02-26)


### Features

* **web:** add @ mention prompt support to home page input ([#419](https://github.com/The-Vibe-Company/companion/issues/419)) ([94dbb4e](https://github.com/The-Vibe-Company/companion/commit/94dbb4e4d44317aa823125678b6210f5c6adee96))
* **web:** implement AI validation mode for permission requests ([#420](https://github.com/The-Vibe-Company/companion/issues/420)) ([3436175](https://github.com/The-Vibe-Company/companion/commit/3436175dfb66810584ef168ad943f0e47086623d))


### Bug Fixes

* **web:** fix plan display colors broken in light mode ([#417](https://github.com/The-Vibe-Company/companion/issues/417)) ([90f6e81](https://github.com/The-Vibe-Company/companion/commit/90f6e8182af098027610bc89481bb7c87c0038f3))

## [0.61.2](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.61.1...the-companion-v0.61.2) (2026-02-25)


### Bug Fixes

* **web:** add auth header to UpdateOverlay server poll ([#410](https://github.com/The-Vibe-Company/companion/issues/410)) ([86e26cb](https://github.com/The-Vibe-Company/companion/commit/86e26cb0a3983b5c5c39aa3a60276bdedf17629a))

## [0.61.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.61.0...the-companion-v0.61.1) (2026-02-24)


### Bug Fixes

* **agents:** replace emoji icons with SVG icon system ([#406](https://github.com/The-Vibe-Company/companion/issues/406)) ([d2ed31b](https://github.com/The-Vibe-Company/companion/commit/d2ed31b477e07d7f8d17e2a19c01599b45e05f69))

## [0.61.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.60.1...the-companion-v0.61.0) (2026-02-24)


### Features

* **web:** add auth, PWA, process panel, editor/files, page redesigns, and theme polish ([#396](https://github.com/The-Vibe-Company/companion/issues/396)) ([cb2f101](https://github.com/The-Vibe-Company/companion/commit/cb2f101d7c2764fbaa0d582ed1022763706c9283))

## [0.60.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.60.0...the-companion-v0.60.1) (2026-02-24)


### Bug Fixes

* **agents:** add resilient webhook copy URL behavior ([#400](https://github.com/The-Vibe-Company/companion/issues/400)) ([07bbf9b](https://github.com/The-Vibe-Company/companion/commit/07bbf9b8e63ec9e20f0bb4ac52fd6d0d18614f71))

## [0.60.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.59.0...the-companion-v0.60.0) (2026-02-24)


### Features

* **agents:** add reusable agent system with triggers, MCP, and scheduling ([#397](https://github.com/The-Vibe-Company/companion/issues/397)) ([1849d5d](https://github.com/The-Vibe-Company/companion/commit/1849d5d7c2a2b3d4036f8b2aebd1adc84f14258e))


### Bug Fixes

* **ci:** rewrite coverage gate to enforce 80% on new/changed files ([#399](https://github.com/The-Vibe-Company/companion/issues/399)) ([e257897](https://github.com/The-Vibe-Company/companion/commit/e257897674024a5cad12f3468c73a7e2f9d7c799))

## [0.59.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.58.2...the-companion-v0.59.0) (2026-02-22)


### Features

* **diff:** use git diff as source of truth; show A/M/D status icons and deleted files ([#385](https://github.com/The-Vibe-Company/companion/issues/385)) ([d1e0db5](https://github.com/The-Vibe-Company/companion/commit/d1e0db5f9b94bd5fe055455bf6b4f69714e350f5))
* **web:** improve streaming reliability and session branching controls ([#381](https://github.com/The-Vibe-Company/companion/issues/381)) ([200ab34](https://github.com/The-Vibe-Company/companion/commit/200ab34f42969e09c1a1e9bbb0ba6df44b791a6e))


### Bug Fixes

* **codex:** normalize rate-limit reset timestamps ([#386](https://github.com/The-Vibe-Company/companion/issues/386)) ([f361696](https://github.com/The-Vibe-Company/companion/commit/f3616960e48dcddccc48c956621c819568157e49))

## [0.58.2](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.58.1...the-companion-v0.58.2) (2026-02-21)


### Bug Fixes

* **editor:** replace vscode tab with codemirror behind settings ([#372](https://github.com/The-Vibe-Company/companion/issues/372)) ([52bc626](https://github.com/The-Vibe-Company/companion/commit/52bc626fdb1a27a06c2e13a2ef6aa59a4f0da9f9))

## [0.58.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.58.0...the-companion-v0.58.1) (2026-02-20)


### Bug Fixes

* **sidebar:** prevent hover overlay and restore archived click ([#370](https://github.com/The-Vibe-Company/companion/issues/370)) ([56abbc1](https://github.com/The-Vibe-Company/companion/commit/56abbc1ca11b5ff34d0a2c1350740d697640b6d9))

## [0.58.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.57.0...the-companion-v0.58.0) (2026-02-20)


### Features

* **sidebar:** redesign session items with status-first layout ([#368](https://github.com/The-Vibe-Company/companion/issues/368)) ([7287cfc](https://github.com/The-Vibe-Company/companion/commit/7287cfcb54cadbc35f1dff2ea7f0e42042b89124))

## [0.57.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.56.1...the-companion-v0.57.0) (2026-02-20)


### Features

* **sidebar:** redesign left sidebar navigation and sessions list ([#365](https://github.com/The-Vibe-Company/companion/issues/365)) ([000a748](https://github.com/The-Vibe-Company/companion/commit/000a7483c4fe7ad1df9dc8b1fa98ff0740c1c303))

## [0.56.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.56.0...the-companion-v0.56.1) (2026-02-19)


### Bug Fixes

* **topbar:** improve diff badge contrast in dark mode ([#359](https://github.com/The-Vibe-Company/companion/issues/359)) ([a995aa1](https://github.com/The-Vibe-Company/companion/commit/a995aa1568576905c6b6e9702b5b5f5cc3ca4527))

## [0.56.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.55.4...the-companion-v0.56.0) (2026-02-19)


### Features

* **editor:** move VS Code editor to dedicated tab with host fallback ([#358](https://github.com/The-Vibe-Company/companion/issues/358)) ([c169027](https://github.com/The-Vibe-Company/companion/commit/c169027ae77f28b9d491c4172b1e01e2af95c3a7))
* **session:** add VS Code editor pane beside shell ([#354](https://github.com/The-Vibe-Company/companion/issues/354)) ([ab10a8d](https://github.com/The-Vibe-Company/companion/commit/ab10a8d09f200ba38a3ee3138505a868b94ace25))


### Bug Fixes

* **settings:** open update overlay on update restart ([#356](https://github.com/The-Vibe-Company/companion/issues/356)) ([2c7989e](https://github.com/The-Vibe-Company/companion/commit/2c7989ee8242c95eebced7cc712a0191271f79e9))

## [0.55.4](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.55.3...the-companion-v0.55.4) (2026-02-19)


### Bug Fixes

* **linear:** add server-side cache to prevent API rate limiting ([#352](https://github.com/The-Vibe-Company/companion/issues/352)) ([843b585](https://github.com/The-Vibe-Company/companion/commit/843b5857a3aefd5ee304fa05aa60fa09d8add1b9))

## [0.55.3](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.55.2...the-companion-v0.55.3) (2026-02-19)


### Bug Fixes

* **update:** add full-screen overlay with auto-refresh after update ([#349](https://github.com/The-Vibe-Company/companion/issues/349)) ([f988b14](https://github.com/The-Vibe-Company/companion/commit/f988b142ea5458cb6654211a24e7cd02d7ee02da))

## [0.55.2](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.55.1...the-companion-v0.55.2) (2026-02-19)


### Bug Fixes

* **server:** map container repo root to host path ([#348](https://github.com/The-Vibe-Company/companion/issues/348)) ([c29f967](https://github.com/The-Vibe-Company/companion/commit/c29f9671d4dcdda876a999906f0e6fd63da8bd27))

## [0.55.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.55.0...the-companion-v0.55.1) (2026-02-19)


### Bug Fixes

* **linear:** show only active issues and prioritize backlog ([#346](https://github.com/The-Vibe-Company/companion/issues/346)) ([c2a6e1a](https://github.com/The-Vibe-Company/companion/commit/c2a6e1a0b8d22d032b516a186d5e23db906fdfc2))

## [0.55.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.54.1...the-companion-v0.55.0) (2026-02-19)


### Features

* **ui:** make right sidebar modular with inline configuration ([#345](https://github.com/The-Vibe-Company/companion/issues/345)) ([a9a7905](https://github.com/The-Vibe-Company/companion/commit/a9a7905374e2dcf0c173b3fa9f04a7f209f75a6f))


### Bug Fixes

* **homepage:** restore linear issue branch auto-selection ([#342](https://github.com/The-Vibe-Company/companion/issues/342)) ([01936e4](https://github.com/The-Vibe-Company/companion/commit/01936e4de89bd925c71d13034c91c95560b5e517))

## [0.54.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.54.0...the-companion-v0.54.1) (2026-02-19)


### Bug Fixes

* **server:** resolve branch from containerized session git state ([#340](https://github.com/The-Vibe-Company/companion/issues/340)) ([304092d](https://github.com/The-Vibe-Company/companion/commit/304092df1c2e3ce8eceaa3c2c39917beb94b2cdb))

## [0.54.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.53.1...the-companion-v0.54.0) (2026-02-19)


### Features

* **integrations:** associate Linear ticket with session in TaskPanel ([#333](https://github.com/The-Vibe-Company/companion/issues/333)) ([943bf36](https://github.com/The-Vibe-Company/companion/commit/943bf36cd3f8fbdfc3f73fa48e7d9cd76fd12ea4))
* **integrations:** attach Linear project to git repo and show recent issues on homepage ([#331](https://github.com/The-Vibe-Company/companion/issues/331)) ([54239d7](https://github.com/The-Vibe-Company/companion/commit/54239d76f12cc7fea06f76ecd4957b8c06a50f05))
* **integrations:** auto-transition Linear issue to In Progress on session launch ([#332](https://github.com/The-Vibe-Company/companion/issues/332)) ([1df0c8c](https://github.com/The-Vibe-Company/companion/commit/1df0c8cb1d9c82f2756047af661611640de42836))


### Bug Fixes

* **ui:** hide Linear context bar when Linear is not configured ([#339](https://github.com/The-Vibe-Company/companion/issues/339)) ([cd4f55f](https://github.com/The-Vibe-Company/companion/commit/cd4f55f83d9ca166368680c6303c93c3b354f782))

## [0.53.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.53.0...the-companion-v0.53.1) (2026-02-19)


### Bug Fixes

* **server:** base new branches on origin/{defaultBranch} instead of stale local ref ([#334](https://github.com/The-Vibe-Company/companion/issues/334)) ([0a736f4](https://github.com/The-Vibe-Company/companion/commit/0a736f4f224db0a79aaca329a70f24f7b7e1b5e7))

## [0.53.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.52.0...the-companion-v0.53.0) (2026-02-19)


### Features

* **linear:** auto-create recommended branch when starting session with Linear issue ([#329](https://github.com/The-Vibe-Company/companion/issues/329)) ([51972b7](https://github.com/The-Vibe-Company/companion/commit/51972b78b32f6a7b2701016b55bf0675a4e13bc3))

## [0.52.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.51.0...the-companion-v0.52.0) (2026-02-19)


### Features

* **codex:** add plan mode with runtime Auto↔Plan toggle ([#325](https://github.com/The-Vibe-Company/companion/issues/325)) ([21ef723](https://github.com/The-Vibe-Company/companion/commit/21ef7237b9666ebd4cc5689c5db05a4b26f10bdd))
* **integrations:** add linear setup, issue search, and startup context ([#326](https://github.com/The-Vibe-Company/companion/issues/326)) ([4612288](https://github.com/The-Vibe-Company/companion/commit/461228845965c45236c0e492f6bef50b71e80a24))


### Bug Fixes

* **integrations:** refine linear settings flow and home card UX ([#328](https://github.com/The-Vibe-Company/companion/issues/328)) ([443b3ec](https://github.com/The-Vibe-Company/companion/commit/443b3ecef48565f13d27c0a913d4504d1d0ef66e))
* **server:** prevent settings undefined overwrite crash ([#327](https://github.com/The-Vibe-Company/companion/issues/327)) ([9173ee2](https://github.com/The-Vibe-Company/companion/commit/9173ee2ed959a6333fb180d3e34f4deaa180c0d9))
* **ui:** improve thinking, tool results, and question prompts ([#321](https://github.com/The-Vibe-Company/companion/issues/321)) ([5c3dd7c](https://github.com/The-Vibe-Company/companion/commit/5c3dd7c501bc23b52c56fee6d5a3995545f8730b))

## [0.51.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.50.3...the-companion-v0.51.0) (2026-02-18)


### Features

* **prompts:** add global prompt library with @ insertion ([#319](https://github.com/The-Vibe-Company/companion/issues/319)) ([10b97b4](https://github.com/The-Vibe-Company/companion/commit/10b97b450c26e57ee0a2a5c96f42bc2c27cbb0c7))
* **server:** allow configuring session storage directory via COMPANION_SESSION_DIR ([#266](https://github.com/The-Vibe-Company/companion/issues/266)) ([3a63bc9](https://github.com/The-Vibe-Company/companion/commit/3a63bc915a16844aa2fbf33f08b60587efb9ea4a))

## [0.50.3](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.50.2...the-companion-v0.50.3) (2026-02-18)


### Bug Fixes

* **topbar:** hide context button on home page ([#317](https://github.com/The-Vibe-Company/companion/issues/317)) ([e5152e5](https://github.com/The-Vibe-Company/companion/commit/e5152e573ffc43ee5ad9aecc7bd76c937dd03d79))

## [0.50.2](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.50.1...the-companion-v0.50.2) (2026-02-18)


### Bug Fixes

* **topbar:** sample active tab color from underlying surface ([#315](https://github.com/The-Vibe-Company/companion/issues/315)) ([ebce0ec](https://github.com/The-Vibe-Company/companion/commit/ebce0ec12b5280ac46a8b63b4511202801009fcc))

## [0.50.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.50.0...the-companion-v0.50.1) (2026-02-18)


### Bug Fixes

* **codex:** use container cwd for docker runtime context ([#313](https://github.com/The-Vibe-Company/companion/issues/313)) ([ba6347b](https://github.com/The-Vibe-Company/companion/commit/ba6347ba90e93ba3e750b13b8687b7e428484725))

## [0.50.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.49.0...the-companion-v0.50.0) (2026-02-18)


### Features

* **docker:** background image pulls and streaming creation progress ([#311](https://github.com/The-Vibe-Company/companion/issues/311)) ([f3a7a5e](https://github.com/The-Vibe-Company/companion/commit/f3a7a5e48bbb371b828f8ffe53c8ad3448f1c07b))

## [0.49.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.48.0...the-companion-v0.49.0) (2026-02-18)


### Features

* **diff:** add diff base setting (last commit vs default branch) ([#308](https://github.com/The-Vibe-Company/companion/issues/308)) ([2a7f427](https://github.com/The-Vibe-Company/companion/commit/2a7f4271ef021db67c5b57d6509fe54853e930cc))


### Bug Fixes

* **docker:** propagate host git identity into containers ([#310](https://github.com/The-Vibe-Company/companion/issues/310)) ([81be828](https://github.com/The-Vibe-Company/companion/commit/81be828db84efb74772ef4cb89d4d83fc5b4e9f5))

## [0.48.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.47.0...the-companion-v0.48.0) (2026-02-18)


### Features

* **session-ui:** redesign tabs, terminal persistence and composer ([#306](https://github.com/The-Vibe-Company/companion/issues/306)) ([4a7fe9f](https://github.com/The-Vibe-Company/companion/commit/4a7fe9f4bdeef0dd41bb24d16dd530ed8c6e1939))


### Bug Fixes

* **ui:** dock session terminal inside workspace and prioritize docker target ([#302](https://github.com/The-Vibe-Company/companion/issues/302)) ([b3f0dd4](https://github.com/The-Vibe-Company/companion/commit/b3f0dd4196af53fd05fd8c432afdc40547a3f2c9))

## [0.47.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.46.1...the-companion-v0.47.0) (2026-02-18)


### Features

* **terminal:** add quick session terminal tabs for host and docker ([#299](https://github.com/The-Vibe-Company/companion/issues/299)) ([e4dfc51](https://github.com/The-Vibe-Company/companion/commit/e4dfc5141c54a898b0a5d4583ef3733b23a7d25d))

## [0.46.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.46.0...the-companion-v0.46.1) (2026-02-17)


### Bug Fixes

* **docker:** remove legacy companion-dev image support ([#295](https://github.com/The-Vibe-Company/companion/issues/295)) ([fe8cc2a](https://github.com/The-Vibe-Company/companion/commit/fe8cc2a57390a5ccd5e2d18605995c043cfa26b4))

## [0.46.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.45.0...the-companion-v0.46.0) (2026-02-16)


### Features

* **containers:** add Codex CLI support in Docker sessions ([#290](https://github.com/The-Vibe-Company/companion/issues/290)) ([992604b](https://github.com/The-Vibe-Company/companion/commit/992604b229542de87cacd8547c7d74955b05c5d8))


### Bug Fixes

* **sidebar:** separate scheduled runs from regular sessions ([#284](https://github.com/The-Vibe-Company/companion/issues/284)) ([cc0f042](https://github.com/The-Vibe-Company/companion/commit/cc0f042472363e40410728c550a7e6e2275ab80b))

## [0.45.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.44.1...the-companion-v0.45.0) (2026-02-16)


### Features

* **containers:** implement workspace isolation and git auth seeding in Docker sessions ([d651cc3](https://github.com/The-Vibe-Company/companion/commit/d651cc3144f65c939bdcb91f7f6900951a161552))
* **routing:** add session ID to URL hash for deep-linking ([#289](https://github.com/The-Vibe-Company/companion/issues/289)) ([ddd15ac](https://github.com/The-Vibe-Company/companion/commit/ddd15ac194390eb7b7bf4d7ff0850d71b2ff498a))
* **ui:** add full-screen session launch overlay ([#287](https://github.com/The-Vibe-Company/companion/issues/287)) ([0f31196](https://github.com/The-Vibe-Company/companion/commit/0f3119629de91271a0f3d92da2124f5028fe543b))


### Bug Fixes

* **ui:** cap textarea height and add overflow scroll for long prompts ([#285](https://github.com/The-Vibe-Company/companion/issues/285)) ([2b26bc7](https://github.com/The-Vibe-Company/companion/commit/2b26bc7b4122d22d29c821d9e1db29cce7dfbc64))

## [0.44.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.44.0...the-companion-v0.44.1) (2026-02-16)


### Bug Fixes

* **containers:** switch Docker registry from ghcr.io to Docker Hub ([525687e](https://github.com/The-Vibe-Company/companion/commit/525687e3e6d4eae3ab1125599c62881ee0ce80ac))

## [0.44.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.43.0...the-companion-v0.44.0) (2026-02-16)


### Features

* **containers:** pull Docker images from ghcr.io + session creation progress UI ([#281](https://github.com/The-Vibe-Company/companion/issues/281)) ([e87cfae](https://github.com/The-Vibe-Company/companion/commit/e87cfaed99010c37e12eca5adcaa30e8e5c07cb6))
* **containers:** replace git worktree isolation with Docker container-based sessions ([#277](https://github.com/The-Vibe-Company/companion/issues/277)) ([92a6172](https://github.com/The-Vibe-Company/companion/commit/92a6172db4bfa4bef613f21fa1bc243c848f7b9d))
* **containers:** seed git auth (gitconfig + gh token) in Docker sessions ([198be0e](https://github.com/The-Vibe-Company/companion/commit/198be0ef7465e3d355e34945fa67151e0457f096))


### Bug Fixes

* **ci:** only tag Docker image as :latest on version tags ([63ca679](https://github.com/The-Vibe-Company/companion/commit/63ca67934ab6d4a9024f5aa6031b4e059baeca79))
* **containers:** rewrite SSH git remotes to HTTPS inside containers ([6c867e3](https://github.com/The-Vibe-Company/companion/commit/6c867e36cc7b76a94c59e646ba37813b4aea651b))

## [0.43.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.42.0...the-companion-v0.43.0) (2026-02-15)


### Features

* **assistant:** add Companion — persistent AI assistant session ([#268](https://github.com/The-Vibe-Company/companion/issues/268)) ([ec0e90b](https://github.com/The-Vibe-Company/companion/commit/ec0e90b8b58f0ec09104590b182941a4d7c9b503))

## [0.42.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.41.0...the-companion-v0.42.0) (2026-02-15)


### Features

* **cron:** add scheduled task system for autonomous sessions ([#84](https://github.com/The-Vibe-Company/companion/issues/84)) ([e02c55a](https://github.com/The-Vibe-Company/companion/commit/e02c55a079bb0f81b71bc7a1fd44b23181d97bb1))

## [0.41.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.40.1...the-companion-v0.41.0) (2026-02-15)


### Features

* **server:** add always-on session recorder with line-based rotation ([#262](https://github.com/The-Vibe-Company/companion/issues/262)) ([369df07](https://github.com/The-Vibe-Company/companion/commit/369df07642f74f7abb523ed0323912f4f6b3d989))
* **ui:** enhanced tool rendering, tool_progress, and Codex session details ([#264](https://github.com/The-Vibe-Company/companion/issues/264)) ([a12963c](https://github.com/The-Vibe-Company/companion/commit/a12963cd014643fdd6785b03ad9e57016c1f7219))


### Bug Fixes

* **ui:** address review comments - stray 0 render, concurrent progress clearing ([#265](https://github.com/The-Vibe-Company/companion/issues/265)) ([6dfdee0](https://github.com/The-Vibe-Company/companion/commit/6dfdee0dbd25bc896e2c3ef37727021130da1808))

## [0.40.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.40.0...the-companion-v0.40.1) (2026-02-15)


### Reverts

* **plugins:** remove event-driven plugin runtime ([#260](https://github.com/The-Vibe-Company/companion/issues/260)) ([ea8011a](https://github.com/The-Vibe-Company/companion/commit/ea8011a714b9bdac096eb7bce8a6eca9b71e0eb1))

## [0.40.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.39.1...the-companion-v0.40.0) (2026-02-14)


### Features

* **plugins:** add event-driven plugin runtime with frontend integration ([#251](https://github.com/The-Vibe-Company/companion/issues/251)) ([fdc7418](https://github.com/The-Vibe-Company/companion/commit/fdc7418b7e0a0e17e31e0dbeaf45a7c0fad810cc))


### Bug Fixes

* **repo:** add tailored greptile code review rules ([#258](https://github.com/The-Vibe-Company/companion/issues/258)) ([2030e55](https://github.com/The-Vibe-Company/companion/commit/2030e553015800b757716393ada8fe2b1527f5bf))

## [0.39.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.39.0...the-companion-v0.39.1) (2026-02-14)


### Bug Fixes

* **ui:** keep session action controls visible on mobile ([#247](https://github.com/The-Vibe-Company/companion/issues/247)) ([209ac9a](https://github.com/The-Vibe-Company/companion/commit/209ac9a3f2d5bd99e3e2dbe46dc9eb7b10e40082))

## [0.39.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.38.0...the-companion-v0.39.0) (2026-02-14)


### Features

* **telemetry:** add posthog analytics, opt-out controls, and CI env wiring ([#238](https://github.com/The-Vibe-Company/companion/issues/238)) ([743aeab](https://github.com/The-Vibe-Company/companion/commit/743aeab86aa5b9141c86f605bbd3572694c80113))

## [0.38.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.37.2...the-companion-v0.38.0) (2026-02-13)


### Features

* **settings:** add application update controls to settings ([#234](https://github.com/The-Vibe-Company/companion/issues/234)) ([17760af](https://github.com/The-Vibe-Company/companion/commit/17760afb3cade5e325b7771cabbe0f78034512e5))


### Bug Fixes

* **landing:** focus messaging on codex, mcp, terminal and secure remote setup ([#237](https://github.com/The-Vibe-Company/companion/issues/237)) ([80759a7](https://github.com/The-Vibe-Company/companion/commit/80759a7ed3209d8aebf1e108d3e0c68d7bb8824f))

## [0.37.2](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.37.1...the-companion-v0.37.2) (2026-02-13)


### Bug Fixes

* **ws:** add durable replay cursors and idempotent message handling ([#232](https://github.com/The-Vibe-Company/companion/issues/232)) ([fba76e7](https://github.com/The-Vibe-Company/companion/commit/fba76e730ea5398a2df9dbda2167c32f49c7668f))

## [0.37.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.37.0...the-companion-v0.37.1) (2026-02-13)


### Bug Fixes

* **settings:** correct auto-renaming helper copy ([#230](https://github.com/The-Vibe-Company/companion/issues/230)) ([5da1586](https://github.com/The-Vibe-Company/companion/commit/5da15865508e6ae5bbcda45e149f64bc966b141c))

## [0.37.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.36.2...the-companion-v0.37.0) (2026-02-13)


### Features

* **ui:** show session name in top bar ([#228](https://github.com/The-Vibe-Company/companion/issues/228)) ([a9dc926](https://github.com/The-Vibe-Company/companion/commit/a9dc926d761c2dbbef741a2e7b05ecba29bd29b8))


### Bug Fixes

* **web:** compare file diffs against default branch ([#226](https://github.com/The-Vibe-Company/companion/issues/226)) ([b437d2c](https://github.com/The-Vibe-Company/companion/commit/b437d2c5705ee32cb4e7964dd1d33113d3470f9d))

## [0.36.2](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.36.1...the-companion-v0.36.2) (2026-02-13)


### Bug Fixes

* **cli-launcher:** bypass shebang to use correct Node for Codex ([#223](https://github.com/The-Vibe-Company/companion/issues/223)) ([9fe1583](https://github.com/The-Vibe-Company/companion/commit/9fe158358880789ec80ea5bd5daf738a261089dc))
* **ui:** move terminal, settings, and environments to full pages ([#224](https://github.com/The-Vibe-Company/companion/issues/224)) ([be1de35](https://github.com/The-Vibe-Company/companion/commit/be1de35e816ac782d4ba5c948f0b00abf0641f75))

## [0.36.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.36.0...the-companion-v0.36.1) (2026-02-13)


### Bug Fixes

* **cli-launcher:** pass enriched PATH to spawned CLI/Codex processes ([#221](https://github.com/The-Vibe-Company/companion/issues/221)) ([661e8b4](https://github.com/The-Vibe-Company/companion/commit/661e8b45d9909b9e59b0ecb396a4fb7a143f2816))

## [0.36.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.35.0...the-companion-v0.36.0) (2026-02-13)


### Features

* add Linux systemd support for service install/uninstall ([#169](https://github.com/The-Vibe-Company/companion/issues/169)) ([73fb3f7](https://github.com/The-Vibe-Company/companion/commit/73fb3f721efde79fec50f9c74a4f078f821c35d3))
* add MCP server management support ([#198](https://github.com/The-Vibe-Company/companion/issues/198)) ([018cf1f](https://github.com/The-Vibe-Company/companion/commit/018cf1f65ea5e281c19a39367f8cccf14ac56c1f))
* Add permission & plan approval E2E tests ([#6](https://github.com/The-Vibe-Company/companion/issues/6)) ([8590a68](https://github.com/The-Vibe-Company/companion/commit/8590a68657f0a06e94795a179ad4bbedae782c63))
* add release-please for automated npm publishing ([#24](https://github.com/The-Vibe-Company/companion/issues/24)) ([93b24ee](https://github.com/The-Vibe-Company/companion/commit/93b24ee4a12b3f32e81f59a348b25e89aaa86dce))
* allow dev server access over Tailscale/LAN ([#33](https://github.com/The-Vibe-Company/companion/issues/33)) ([9599d7a](https://github.com/The-Vibe-Company/companion/commit/9599d7ad4e2823d51c8fa262e1dcd96eeb056244))
* claude.md update ([7fa4e7a](https://github.com/The-Vibe-Company/companion/commit/7fa4e7adfdc7c409cfeed4e8a11f237ff0572234))
* **cli:** add service install/uninstall and separate dev/prod ports ([#155](https://github.com/The-Vibe-Company/companion/issues/155)) ([a4e5ba6](https://github.com/The-Vibe-Company/companion/commit/a4e5ba6ced2cc8041f61b303b0205f36e50b7594))
* **cli:** add stop and restart service commands ([#185](https://github.com/The-Vibe-Company/companion/issues/185)) ([04da8e5](https://github.com/The-Vibe-Company/companion/commit/04da8e5a3d3f0e363f662cdd6bca6145eaec479f))
* **cli:** start and stop Companion via daemon service ([#201](https://github.com/The-Vibe-Company/companion/issues/201)) ([39e2b79](https://github.com/The-Vibe-Company/companion/commit/39e2b79a6dbb70e7c7dcaf3ccbaf2116ac26b43a))
* **codex:** add offline protocol compatibility guardrails and playground coverage ([#194](https://github.com/The-Vibe-Company/companion/issues/194)) ([bf0a43e](https://github.com/The-Vibe-Company/companion/commit/bf0a43e5fdc791166e76391c0ee1ad3cf18dae10))
* Corriger menu dossier mobile et décalage clavier ([#151](https://github.com/The-Vibe-Company/companion/issues/151)) ([8068925](https://github.com/The-Vibe-Company/companion/commit/8068925f6a5ec5c6b7a40b36398bd4f9be04708d))
* e2e permissions plans ([#9](https://github.com/The-Vibe-Company/companion/issues/9)) ([53b38bf](https://github.com/The-Vibe-Company/companion/commit/53b38bfd4e773454492a3fea10e8db7ffd3fd768))
* Fix Diffs panel for worktree/relative paths and untracked files ([#165](https://github.com/The-Vibe-Company/companion/issues/165)) ([6810643](https://github.com/The-Vibe-Company/companion/commit/681064328d2bf3f4fc5c3a1867abc1536d2d54f3))
* Hide successful no-output command results ([#139](https://github.com/The-Vibe-Company/companion/issues/139)) ([a66e386](https://github.com/The-Vibe-Company/companion/commit/a66e386491e6887c5684cd70f63cc49cac0a64b7))
* **landing:** add marketing landing page for thecompanion.sh ([#128](https://github.com/The-Vibe-Company/companion/issues/128)) ([170b89c](https://github.com/The-Vibe-Company/companion/commit/170b89c72012dfb0ba68239a7665634d65275aa3))
* OpenRouter-based session auto-naming + settings page ([#168](https://github.com/The-Vibe-Company/companion/issues/168)) ([a86b1e7](https://github.com/The-Vibe-Company/companion/commit/a86b1e711ff1c38985bb3d622c6ec372a266637e))
* protocol conformance fixes and improved E2E tests ([#14](https://github.com/The-Vibe-Company/companion/issues/14)) ([51b13b9](https://github.com/The-Vibe-Company/companion/commit/51b13b9d647de6c92881b1abb61161f39152e0ef))
* Redesign README as a landing page with API-first documentation ([#7](https://github.com/The-Vibe-Company/companion/issues/7)) ([a59e1b4](https://github.com/The-Vibe-Company/companion/commit/a59e1b4604baf87faa32af7d62e4846afae49dbe))
* **sidebar:** group sound and alerts under notification ([#203](https://github.com/The-Vibe-Company/companion/issues/203)) ([0077e75](https://github.com/The-Vibe-Company/companion/commit/0077e75208e7505a53db8a829a9480a77b8c3916))
* simplified claude() API, unified endpoints, and landing page README ([#12](https://github.com/The-Vibe-Company/companion/issues/12)) ([aa2e535](https://github.com/The-Vibe-Company/companion/commit/aa2e535fe0a83b726ff2a2c08359e55973a9136b))
* The Vibe Companion complete web UI rewrite + npm package ([#23](https://github.com/The-Vibe-Company/companion/issues/23)) ([0bdc77a](https://github.com/The-Vibe-Company/companion/commit/0bdc77a81b21cd9d08ba29ea48844e73df3a1852))
* trigger release for statusline capture ([#19](https://github.com/The-Vibe-Company/companion/issues/19)) ([cedc9df](https://github.com/The-Vibe-Company/companion/commit/cedc9dfb7445344bdb43a1a756f1d2e538e08c76))
* **web:** adaptive server-side PR polling with WebSocket push ([#178](https://github.com/The-Vibe-Company/companion/issues/178)) ([57939e4](https://github.com/The-Vibe-Company/companion/commit/57939e4030a4b0e5a7dae39d93c34944e3bdff0f))
* **web:** add browser web notifications ([#191](https://github.com/The-Vibe-Company/companion/issues/191)) ([092c59a](https://github.com/The-Vibe-Company/companion/commit/092c59aff620aa2b2eac51903c01ad7cb0c4bc8e))
* **web:** add CLAUDE.md editor button in TopBar ([#170](https://github.com/The-Vibe-Company/companion/issues/170)) ([f553b9b](https://github.com/The-Vibe-Company/companion/commit/f553b9b86842f0b47c0bf24b08903e0352b7b078))
* **web:** add Clawd-inspired pixel art logo and favicon ([#70](https://github.com/The-Vibe-Company/companion/issues/70)) ([b3994ef](https://github.com/The-Vibe-Company/companion/commit/b3994eff2eac62c3cf8f40a8c31b720c910a7601))
* **web:** add component playground and ExitPlanMode display ([#36](https://github.com/The-Vibe-Company/companion/issues/36)) ([e958be7](https://github.com/The-Vibe-Company/companion/commit/e958be780f1b6e1a8f65daedbf968cdf6ef47798))
* **web:** add embedded code editor with file tree, changed files tracking, and diff view ([#81](https://github.com/The-Vibe-Company/companion/issues/81)) ([3ed0957](https://github.com/The-Vibe-Company/companion/commit/3ed095790c73edeef911ab4c73d74f1998100c5c))
* **web:** add embedded terminal in sidebar ([#175](https://github.com/The-Vibe-Company/companion/issues/175)) ([e711c5d](https://github.com/The-Vibe-Company/companion/commit/e711c5d5ef40edfa9c265642383a4c526b9b3ece))
* **web:** add git worktree support for isolated multi-branch sessions ([#64](https://github.com/The-Vibe-Company/companion/issues/64)) ([fee39d6](https://github.com/The-Vibe-Company/companion/commit/fee39d62986cd99700ba78c84a1f586331955ff8))
* **web:** add GitHub PR status to TaskPanel sidebar ([#166](https://github.com/The-Vibe-Company/companion/issues/166)) ([6ace3b2](https://github.com/The-Vibe-Company/companion/commit/6ace3b2944ec9e9082a11a45fe0798f0f5f41e55))
* **web:** add missing message-flow components to Playground ([#156](https://github.com/The-Vibe-Company/companion/issues/156)) ([ef6c27d](https://github.com/The-Vibe-Company/companion/commit/ef6c27dfa950c11b09394c74c4452c0b02aed8fb))
* **web:** add notification sound on task completion ([#99](https://github.com/The-Vibe-Company/companion/issues/99)) ([337c735](https://github.com/The-Vibe-Company/companion/commit/337c735e8267f076ada4b9ef01632d37376ec2d0))
* **web:** add OpenAI Codex CLI backend integration ([#100](https://github.com/The-Vibe-Company/companion/issues/100)) ([54e3c1a](https://github.com/The-Vibe-Company/companion/commit/54e3c1a2b359719d7983fa9ee857507e1446f505))
* **web:** add per-session usage limits with OAuth refresh and Codex support ([24ebd32](https://github.com/The-Vibe-Company/companion/commit/24ebd32f5ec617290b6b93e8bc76972a3b80d6a9))
* **web:** add permission suggestions and pending permission indicators ([10422c1](https://github.com/The-Vibe-Company/companion/commit/10422c1464b6ad4bc45eb90e6cd9ebbc0ebeac92))
* **web:** add PWA support for mobile home screen install ([#116](https://github.com/The-Vibe-Company/companion/issues/116)) ([85e605f](https://github.com/The-Vibe-Company/companion/commit/85e605fd758ee952e0d5b1dbc6f7065b514844a7))
* **web:** add update-available banner with auto-update for service mode ([#158](https://github.com/The-Vibe-Company/companion/issues/158)) ([727bd7f](https://github.com/The-Vibe-Company/companion/commit/727bd7fbd16557fd63ce41632592c1485e69713c))
* **web:** add usage limits display in session panel ([#97](https://github.com/The-Vibe-Company/companion/issues/97)) ([d29f489](https://github.com/The-Vibe-Company/companion/commit/d29f489ed9951d36ff45ec240410ffd8ffdf05eb))
* **web:** archive sessions instead of deleting them ([#56](https://github.com/The-Vibe-Company/companion/issues/56)) ([489d608](https://github.com/The-Vibe-Company/companion/commit/489d6087fc99b9131386547edaf3bd303a114090))
* **web:** enlarge homepage logo as hero element ([#71](https://github.com/The-Vibe-Company/companion/issues/71)) ([18ead74](https://github.com/The-Vibe-Company/companion/commit/18ead7436d3ebbe9d766754ddb17aa504c63703f))
* **web:** git fetch on branch picker open ([#72](https://github.com/The-Vibe-Company/companion/issues/72)) ([f110405](https://github.com/The-Vibe-Company/companion/commit/f110405edbd0f00454edd65ed72197daf0293182))
* **web:** git info display, folder dropdown fix, dev workflow ([#43](https://github.com/The-Vibe-Company/companion/issues/43)) ([1fe2069](https://github.com/The-Vibe-Company/companion/commit/1fe2069a7db17b410e383f883c934ee1662c2171))
* **web:** git worktree support with branch picker and git pull ([#65](https://github.com/The-Vibe-Company/companion/issues/65)) ([4d0c9c8](https://github.com/The-Vibe-Company/companion/commit/4d0c9c83f4fe13be863313d6c945ce0b671a7f8a))
* **web:** group sidebar sessions by project directory ([#117](https://github.com/The-Vibe-Company/companion/issues/117)) ([deceb59](https://github.com/The-Vibe-Company/companion/commit/deceb599975f53141e9c0bd6c7675437f96978b8))
* **web:** named environment profiles (~/.companion/envs/) ([#50](https://github.com/The-Vibe-Company/companion/issues/50)) ([eaa1a49](https://github.com/The-Vibe-Company/companion/commit/eaa1a497f3be61f2f71f9467e93fa2b65be19095))
* **web:** persist sessions to disk for dev mode resilience ([#45](https://github.com/The-Vibe-Company/companion/issues/45)) ([c943d00](https://github.com/The-Vibe-Company/companion/commit/c943d0047b728854f059e26facde950e08cdfe0c))
* **web:** redesign session list with avatars, auto-reconnect, and git info ([#111](https://github.com/The-Vibe-Company/companion/issues/111)) ([8a7284b](https://github.com/The-Vibe-Company/companion/commit/8a7284b3c08dc301a879924aea133945697b037a))
* **web:** replace CodeMirror editor with unified diff viewer ([#160](https://github.com/The-Vibe-Company/companion/issues/160)) ([f9b6869](https://github.com/The-Vibe-Company/companion/commit/f9b686902011ffd194a118cc1cb022bac71eaa3b))
* **web:** replace folder picker dropdown with fixed-size modal ([#76](https://github.com/The-Vibe-Company/companion/issues/76)) ([979e395](https://github.com/The-Vibe-Company/companion/commit/979e395b530cdb21e6a073ba60e33ea8ac497e2a))
* **web:** session rename persistence + auto-generated titles ([#79](https://github.com/The-Vibe-Company/companion/issues/79)) ([e1dc58c](https://github.com/The-Vibe-Company/companion/commit/e1dc58ce8ab9a619d36f2261cce89b90cfdb70d6))
* **web:** warn when branch is behind remote before session creation ([#127](https://github.com/The-Vibe-Company/companion/issues/127)) ([ef89d5c](https://github.com/The-Vibe-Company/companion/commit/ef89d5c208ca5da006aaa88b78dbd647186fb0df))


### Bug Fixes

* add web/dist to gitignore ([#2](https://github.com/The-Vibe-Company/companion/issues/2)) ([b9ac264](https://github.com/The-Vibe-Company/companion/commit/b9ac264fbb99415517636517e8f503d40fe3253d))
* always update statusLine settings on agent spawn ([#21](https://github.com/The-Vibe-Company/companion/issues/21)) ([71c343c](https://github.com/The-Vibe-Company/companion/commit/71c343cfd29fff3204ad0cc2986ff000d1be5adc))
* auto-accept workspace trust prompt and handle idle in ask() ([#16](https://github.com/The-Vibe-Company/companion/issues/16)) ([ded31b4](https://github.com/The-Vibe-Company/companion/commit/ded31b4cf9900f7ed8c3ff373ef16ae8f1e8a886))
* checkout selected branch when worktree mode is off ([#68](https://github.com/The-Vibe-Company/companion/issues/68)) ([500f3b1](https://github.com/The-Vibe-Company/companion/commit/500f3b112c5ccc646c7965344b5774efe1338377))
* **cli:** auto-update restarts service reliably via explicit systemctl/launchctl ([#208](https://github.com/The-Vibe-Company/companion/issues/208)) ([33fa67e](https://github.com/The-Vibe-Company/companion/commit/33fa67ebd75609b9a7b8700ce67b1dd949663b06))
* **cli:** expose stop/restart in help and add test ([#188](https://github.com/The-Vibe-Company/companion/issues/188)) ([c307525](https://github.com/The-Vibe-Company/companion/commit/c30752545f2137fd7c03525d5bb7f5f8851271d4))
* **cli:** fix Linux systemd service management (start, auto-restart) ([#213](https://github.com/The-Vibe-Company/companion/issues/213)) ([fc1dd65](https://github.com/The-Vibe-Company/companion/commit/fc1dd65a9fd32958d47499af1b35992a0c10fe8e))
* **cli:** refresh systemd unit file on start/restart to prevent restart loops ([#215](https://github.com/The-Vibe-Company/companion/issues/215)) ([35f80d9](https://github.com/The-Vibe-Company/companion/commit/35f80d963b1f0f0feccf7215a9bd4711b4520a12))
* **cli:** resolve binaries via user shell PATH when running as service ([#216](https://github.com/The-Vibe-Company/companion/issues/216)) ([47e4967](https://github.com/The-Vibe-Company/companion/commit/47e4967215a5bfd84c8afc2a86ce42151c73d187))
* **codex:** fix 3 critical bugs in Codex backend integration ([#147](https://github.com/The-Vibe-Company/companion/issues/147)) ([0ec92db](https://github.com/The-Vibe-Company/companion/commit/0ec92db909c7be42f94cc21d2890c9c123702dd7))
* **codex:** handle init failure gracefully and isolate per-session CODEX_HOME ([#210](https://github.com/The-Vibe-Company/companion/issues/210)) ([f4efcea](https://github.com/The-Vibe-Company/companion/commit/f4efceace6c260de92df728335678b7bded3e144))
* make service stop actually stop on macOS and refresh stale update checks ([#192](https://github.com/The-Vibe-Company/companion/issues/192)) ([f608f64](https://github.com/The-Vibe-Company/companion/commit/f608f64887bf78b2cca909aa20bd87e4a897ce94))
* remove vibe alias, update repo URLs to companion ([#30](https://github.com/The-Vibe-Company/companion/issues/30)) ([4f7b47c](https://github.com/The-Vibe-Company/companion/commit/4f7b47cba86c278e89fe81292fea9b8b3e75c035))
* scope permission requests to their session tab ([#35](https://github.com/The-Vibe-Company/companion/issues/35)) ([ef9f41c](https://github.com/The-Vibe-Company/companion/commit/ef9f41c8589e382de1db719984931bc4e91aeb11))
* show pasted images in chat history ([#32](https://github.com/The-Vibe-Company/companion/issues/32)) ([46365be](https://github.com/The-Vibe-Company/companion/commit/46365be45ae8b325100ed296617455c105d4d52e))
* **sidebar:** nest notification toggles behind disclosure ([#207](https://github.com/The-Vibe-Company/companion/issues/207)) ([87e71b8](https://github.com/The-Vibe-Company/companion/commit/87e71b8f5bf3e47c96421bca315ac412934a7dc2))
* **task-panel:** enable scrolling for long MCP sections ([#204](https://github.com/The-Vibe-Company/companion/issues/204)) ([b98abbb](https://github.com/The-Vibe-Company/companion/commit/b98abbbea4355c7e91d4dc322e53e638f4e4c542))
* track all commits in release-please, not just web/ ([#27](https://github.com/The-Vibe-Company/companion/issues/27)) ([d49f649](https://github.com/The-Vibe-Company/companion/commit/d49f64996d02807baf0482ce3c3607ae59f78638))
* use correct secret name NPM_PUBLISH_TOKEN in publish workflow ([e296ab0](https://github.com/The-Vibe-Company/companion/commit/e296ab0fabd6345b1f21c7094ca1f8d6f6af79cb))
* use correct secret name NPM_PUBLISH_TOKEN in publish workflow ([#26](https://github.com/The-Vibe-Company/companion/issues/26)) ([61eed5a](https://github.com/The-Vibe-Company/companion/commit/61eed5addd6e332fac360d9ae8239f1b0f93868e))
* use random suffixes for worktree branch names ([#88](https://github.com/The-Vibe-Company/companion/issues/88)) ([0b79f9a](https://github.com/The-Vibe-Company/companion/commit/0b79f9af172595cb84810b5d4cd65e0ed9c8e23d))
* **web:** always generate unique branch names for worktrees with forceNew ([#131](https://github.com/The-Vibe-Company/companion/issues/131)) ([cd62d4a](https://github.com/The-Vibe-Company/companion/commit/cd62d4ac8fae0b56cdef0ff850eab4a8c707f99b))
* **web:** chat scroll and composer visibility in plan mode ([#55](https://github.com/The-Vibe-Company/companion/issues/55)) ([4cff10c](https://github.com/The-Vibe-Company/companion/commit/4cff10cde297b7142c088584b6dd83060902c526))
* **web:** deduplicate messages on WebSocket reconnection ([#150](https://github.com/The-Vibe-Company/companion/issues/150)) ([a81bb3d](https://github.com/The-Vibe-Company/companion/commit/a81bb3d878957f1f18234a5f9194d1d8064f795c))
* **web:** default folder picker to home directory instead of server cwd ([#122](https://github.com/The-Vibe-Company/companion/issues/122)) ([7b8a4c7](https://github.com/The-Vibe-Company/companion/commit/7b8a4c71f32c68ffcc907269e88b3711c0d5af7a))
* **web:** enable codex web search when internet toggle is on ([#135](https://github.com/The-Vibe-Company/companion/issues/135)) ([8d9f0b0](https://github.com/The-Vibe-Company/companion/commit/8d9f0b002dcafcfc020862cb107777d75fc2580e))
* **web:** fetch and pull selected branch on session create ([#137](https://github.com/The-Vibe-Company/companion/issues/137)) ([9cdbbe1](https://github.com/The-Vibe-Company/companion/commit/9cdbbe1e151f024bd41f60e20c60e2f092ba7014))
* **web:** fix Codex approval policy and Composer mode labels ([#106](https://github.com/The-Vibe-Company/companion/issues/106)) ([fd5c2f1](https://github.com/The-Vibe-Company/companion/commit/fd5c2f15b144eb2ae9ec809fdb6ee19e797dc15a))
* **web:** fix session auto-rename and add blur-to-focus animation ([#86](https://github.com/The-Vibe-Company/companion/issues/86)) ([6d3c91f](https://github.com/The-Vibe-Company/companion/commit/6d3c91f73a65054e2c15727e90ca554af70eed28))
* **web:** fix WritableStream locked race condition in Codex adapter ([b43569d](https://github.com/The-Vibe-Company/companion/commit/b43569dbb3d154a303d60ec6bc2007b5a7bcedea))
* **web:** improve light mode contrast ([#89](https://github.com/The-Vibe-Company/companion/issues/89)) ([7ac7886](https://github.com/The-Vibe-Company/companion/commit/7ac7886fc6305e3ec45698a1c7c91b72a91c7c44))
* **web:** improve responsive design across all components ([#85](https://github.com/The-Vibe-Company/companion/issues/85)) ([0750fbb](https://github.com/The-Vibe-Company/companion/commit/0750fbbbe456d79bc104fdbdaf8f08e8795a3b62))
* **web:** isolate worktree sessions with proper branch-tracking ([#74](https://github.com/The-Vibe-Company/companion/issues/74)) ([764d7a7](https://github.com/The-Vibe-Company/companion/commit/764d7a7f5391a686408a8542421f771da341d5db))
* **web:** polyfill localStorage for Node.js 22+ ([#149](https://github.com/The-Vibe-Company/companion/issues/149)) ([602c684](https://github.com/The-Vibe-Company/companion/commit/602c6841f03677ec3f419860469e39b791968de6))
* **web:** prevent iOS auto-zoom on mobile input focus ([#102](https://github.com/The-Vibe-Company/companion/issues/102)) ([18ee23f](https://github.com/The-Vibe-Company/companion/commit/18ee23f6f1674fbcf5e1be25f8c4e23510bc12b5))
* **web:** prevent mobile keyboard layout shift and iOS zoom on branch selector ([#159](https://github.com/The-Vibe-Company/companion/issues/159)) ([4276afd](https://github.com/The-Vibe-Company/companion/commit/4276afd4390808d9d040555652c80bd1461c45b7))
* **web:** refresh git branch tracking after session start ([#195](https://github.com/The-Vibe-Company/companion/issues/195)) ([c3cb47b](https://github.com/The-Vibe-Company/companion/commit/c3cb47b56257b866b76abbb66709694cb26e0925))
* **web:** resolve [object Object] display for Codex file edit results ([#133](https://github.com/The-Vibe-Company/companion/issues/133)) ([9cc21a7](https://github.com/The-Vibe-Company/companion/commit/9cc21a78064cf07bb90174dd87bbfbd367516c90))
* **web:** resolve original repo root for worktree sessions in sidebar grouping ([#120](https://github.com/The-Vibe-Company/companion/issues/120)) ([8925ac9](https://github.com/The-Vibe-Company/companion/commit/8925ac9f540b3cd2520268539d21b0267b2dadb1))
* **web:** session reconnection with auto-relaunch and persist ([#49](https://github.com/The-Vibe-Company/companion/issues/49)) ([f58e542](https://github.com/The-Vibe-Company/companion/commit/f58e5428847a342069e6790fa7d70f190bc5f396))
* **web:** stable session ordering — sort by creation date only ([#173](https://github.com/The-Vibe-Company/companion/issues/173)) ([05c3a06](https://github.com/The-Vibe-Company/companion/commit/05c3a0652b823c5ca20b233be164a899f9920caf))
* **web:** unset CLAUDECODE env var to prevent CLI nesting guard rejec… ([#181](https://github.com/The-Vibe-Company/companion/issues/181)) ([75e264a](https://github.com/The-Vibe-Company/companion/commit/75e264a0be975dadbf3d56e64b990e0e07b12777))
* **web:** use --resume on CLI relaunch to restore conversation context ([#46](https://github.com/The-Vibe-Company/companion/issues/46)) ([3e2b5bd](https://github.com/The-Vibe-Company/companion/commit/3e2b5bdd39bd265ca5675784227a9f1b4f2a8aa3))

## [0.35.0](https://github.com/The-Vibe-Company/companion/compare/thecompanion-v0.34.5...thecompanion-v0.35.0) (2026-02-13)


### Features

* add Linux systemd support for service install/uninstall ([#169](https://github.com/The-Vibe-Company/companion/issues/169)) ([73fb3f7](https://github.com/The-Vibe-Company/companion/commit/73fb3f721efde79fec50f9c74a4f078f821c35d3))
* add MCP server management support ([#198](https://github.com/The-Vibe-Company/companion/issues/198)) ([018cf1f](https://github.com/The-Vibe-Company/companion/commit/018cf1f65ea5e281c19a39367f8cccf14ac56c1f))
* Add permission & plan approval E2E tests ([#6](https://github.com/The-Vibe-Company/companion/issues/6)) ([8590a68](https://github.com/The-Vibe-Company/companion/commit/8590a68657f0a06e94795a179ad4bbedae782c63))
* add release-please for automated npm publishing ([#24](https://github.com/The-Vibe-Company/companion/issues/24)) ([93b24ee](https://github.com/The-Vibe-Company/companion/commit/93b24ee4a12b3f32e81f59a348b25e89aaa86dce))
* allow dev server access over Tailscale/LAN ([#33](https://github.com/The-Vibe-Company/companion/issues/33)) ([9599d7a](https://github.com/The-Vibe-Company/companion/commit/9599d7ad4e2823d51c8fa262e1dcd96eeb056244))
* claude.md update ([7fa4e7a](https://github.com/The-Vibe-Company/companion/commit/7fa4e7adfdc7c409cfeed4e8a11f237ff0572234))
* **cli:** add service install/uninstall and separate dev/prod ports ([#155](https://github.com/The-Vibe-Company/companion/issues/155)) ([a4e5ba6](https://github.com/The-Vibe-Company/companion/commit/a4e5ba6ced2cc8041f61b303b0205f36e50b7594))
* **cli:** add stop and restart service commands ([#185](https://github.com/The-Vibe-Company/companion/issues/185)) ([04da8e5](https://github.com/The-Vibe-Company/companion/commit/04da8e5a3d3f0e363f662cdd6bca6145eaec479f))
* **cli:** start and stop Companion via daemon service ([#201](https://github.com/The-Vibe-Company/companion/issues/201)) ([39e2b79](https://github.com/The-Vibe-Company/companion/commit/39e2b79a6dbb70e7c7dcaf3ccbaf2116ac26b43a))
* **codex:** add offline protocol compatibility guardrails and playground coverage ([#194](https://github.com/The-Vibe-Company/companion/issues/194)) ([bf0a43e](https://github.com/The-Vibe-Company/companion/commit/bf0a43e5fdc791166e76391c0ee1ad3cf18dae10))
* Corriger menu dossier mobile et décalage clavier ([#151](https://github.com/The-Vibe-Company/companion/issues/151)) ([8068925](https://github.com/The-Vibe-Company/companion/commit/8068925f6a5ec5c6b7a40b36398bd4f9be04708d))
* e2e permissions plans ([#9](https://github.com/The-Vibe-Company/companion/issues/9)) ([53b38bf](https://github.com/The-Vibe-Company/companion/commit/53b38bfd4e773454492a3fea10e8db7ffd3fd768))
* Fix Diffs panel for worktree/relative paths and untracked files ([#165](https://github.com/The-Vibe-Company/companion/issues/165)) ([6810643](https://github.com/The-Vibe-Company/companion/commit/681064328d2bf3f4fc5c3a1867abc1536d2d54f3))
* Hide successful no-output command results ([#139](https://github.com/The-Vibe-Company/companion/issues/139)) ([a66e386](https://github.com/The-Vibe-Company/companion/commit/a66e386491e6887c5684cd70f63cc49cac0a64b7))
* **landing:** add marketing landing page for thecompanion.sh ([#128](https://github.com/The-Vibe-Company/companion/issues/128)) ([170b89c](https://github.com/The-Vibe-Company/companion/commit/170b89c72012dfb0ba68239a7665634d65275aa3))
* OpenRouter-based session auto-naming + settings page ([#168](https://github.com/The-Vibe-Company/companion/issues/168)) ([a86b1e7](https://github.com/The-Vibe-Company/companion/commit/a86b1e711ff1c38985bb3d622c6ec372a266637e))
* protocol conformance fixes and improved E2E tests ([#14](https://github.com/The-Vibe-Company/companion/issues/14)) ([51b13b9](https://github.com/The-Vibe-Company/companion/commit/51b13b9d647de6c92881b1abb61161f39152e0ef))
* Redesign README as a landing page with API-first documentation ([#7](https://github.com/The-Vibe-Company/companion/issues/7)) ([a59e1b4](https://github.com/The-Vibe-Company/companion/commit/a59e1b4604baf87faa32af7d62e4846afae49dbe))
* **sidebar:** group sound and alerts under notification ([#203](https://github.com/The-Vibe-Company/companion/issues/203)) ([0077e75](https://github.com/The-Vibe-Company/companion/commit/0077e75208e7505a53db8a829a9480a77b8c3916))
* simplified claude() API, unified endpoints, and landing page README ([#12](https://github.com/The-Vibe-Company/companion/issues/12)) ([aa2e535](https://github.com/The-Vibe-Company/companion/commit/aa2e535fe0a83b726ff2a2c08359e55973a9136b))
* The Vibe Companion complete web UI rewrite + npm package ([#23](https://github.com/The-Vibe-Company/companion/issues/23)) ([0bdc77a](https://github.com/The-Vibe-Company/companion/commit/0bdc77a81b21cd9d08ba29ea48844e73df3a1852))
* trigger release for statusline capture ([#19](https://github.com/The-Vibe-Company/companion/issues/19)) ([cedc9df](https://github.com/The-Vibe-Company/companion/commit/cedc9dfb7445344bdb43a1a756f1d2e538e08c76))
* **web:** adaptive server-side PR polling with WebSocket push ([#178](https://github.com/The-Vibe-Company/companion/issues/178)) ([57939e4](https://github.com/The-Vibe-Company/companion/commit/57939e4030a4b0e5a7dae39d93c34944e3bdff0f))
* **web:** add browser web notifications ([#191](https://github.com/The-Vibe-Company/companion/issues/191)) ([092c59a](https://github.com/The-Vibe-Company/companion/commit/092c59aff620aa2b2eac51903c01ad7cb0c4bc8e))
* **web:** add CLAUDE.md editor button in TopBar ([#170](https://github.com/The-Vibe-Company/companion/issues/170)) ([f553b9b](https://github.com/The-Vibe-Company/companion/commit/f553b9b86842f0b47c0bf24b08903e0352b7b078))
* **web:** add Clawd-inspired pixel art logo and favicon ([#70](https://github.com/The-Vibe-Company/companion/issues/70)) ([b3994ef](https://github.com/The-Vibe-Company/companion/commit/b3994eff2eac62c3cf8f40a8c31b720c910a7601))
* **web:** add component playground and ExitPlanMode display ([#36](https://github.com/The-Vibe-Company/companion/issues/36)) ([e958be7](https://github.com/The-Vibe-Company/companion/commit/e958be780f1b6e1a8f65daedbf968cdf6ef47798))
* **web:** add embedded code editor with file tree, changed files tracking, and diff view ([#81](https://github.com/The-Vibe-Company/companion/issues/81)) ([3ed0957](https://github.com/The-Vibe-Company/companion/commit/3ed095790c73edeef911ab4c73d74f1998100c5c))
* **web:** add embedded terminal in sidebar ([#175](https://github.com/The-Vibe-Company/companion/issues/175)) ([e711c5d](https://github.com/The-Vibe-Company/companion/commit/e711c5d5ef40edfa9c265642383a4c526b9b3ece))
* **web:** add git worktree support for isolated multi-branch sessions ([#64](https://github.com/The-Vibe-Company/companion/issues/64)) ([fee39d6](https://github.com/The-Vibe-Company/companion/commit/fee39d62986cd99700ba78c84a1f586331955ff8))
* **web:** add GitHub PR status to TaskPanel sidebar ([#166](https://github.com/The-Vibe-Company/companion/issues/166)) ([6ace3b2](https://github.com/The-Vibe-Company/companion/commit/6ace3b2944ec9e9082a11a45fe0798f0f5f41e55))
* **web:** add missing message-flow components to Playground ([#156](https://github.com/The-Vibe-Company/companion/issues/156)) ([ef6c27d](https://github.com/The-Vibe-Company/companion/commit/ef6c27dfa950c11b09394c74c4452c0b02aed8fb))
* **web:** add notification sound on task completion ([#99](https://github.com/The-Vibe-Company/companion/issues/99)) ([337c735](https://github.com/The-Vibe-Company/companion/commit/337c735e8267f076ada4b9ef01632d37376ec2d0))
* **web:** add OpenAI Codex CLI backend integration ([#100](https://github.com/The-Vibe-Company/companion/issues/100)) ([54e3c1a](https://github.com/The-Vibe-Company/companion/commit/54e3c1a2b359719d7983fa9ee857507e1446f505))
* **web:** add per-session usage limits with OAuth refresh and Codex support ([24ebd32](https://github.com/The-Vibe-Company/companion/commit/24ebd32f5ec617290b6b93e8bc76972a3b80d6a9))
* **web:** add permission suggestions and pending permission indicators ([10422c1](https://github.com/The-Vibe-Company/companion/commit/10422c1464b6ad4bc45eb90e6cd9ebbc0ebeac92))
* **web:** add PWA support for mobile home screen install ([#116](https://github.com/The-Vibe-Company/companion/issues/116)) ([85e605f](https://github.com/The-Vibe-Company/companion/commit/85e605fd758ee952e0d5b1dbc6f7065b514844a7))
* **web:** add update-available banner with auto-update for service mode ([#158](https://github.com/The-Vibe-Company/companion/issues/158)) ([727bd7f](https://github.com/The-Vibe-Company/companion/commit/727bd7fbd16557fd63ce41632592c1485e69713c))
* **web:** add usage limits display in session panel ([#97](https://github.com/The-Vibe-Company/companion/issues/97)) ([d29f489](https://github.com/The-Vibe-Company/companion/commit/d29f489ed9951d36ff45ec240410ffd8ffdf05eb))
* **web:** archive sessions instead of deleting them ([#56](https://github.com/The-Vibe-Company/companion/issues/56)) ([489d608](https://github.com/The-Vibe-Company/companion/commit/489d6087fc99b9131386547edaf3bd303a114090))
* **web:** enlarge homepage logo as hero element ([#71](https://github.com/The-Vibe-Company/companion/issues/71)) ([18ead74](https://github.com/The-Vibe-Company/companion/commit/18ead7436d3ebbe9d766754ddb17aa504c63703f))
* **web:** git fetch on branch picker open ([#72](https://github.com/The-Vibe-Company/companion/issues/72)) ([f110405](https://github.com/The-Vibe-Company/companion/commit/f110405edbd0f00454edd65ed72197daf0293182))
* **web:** git info display, folder dropdown fix, dev workflow ([#43](https://github.com/The-Vibe-Company/companion/issues/43)) ([1fe2069](https://github.com/The-Vibe-Company/companion/commit/1fe2069a7db17b410e383f883c934ee1662c2171))
* **web:** git worktree support with branch picker and git pull ([#65](https://github.com/The-Vibe-Company/companion/issues/65)) ([4d0c9c8](https://github.com/The-Vibe-Company/companion/commit/4d0c9c83f4fe13be863313d6c945ce0b671a7f8a))
* **web:** group sidebar sessions by project directory ([#117](https://github.com/The-Vibe-Company/companion/issues/117)) ([deceb59](https://github.com/The-Vibe-Company/companion/commit/deceb599975f53141e9c0bd6c7675437f96978b8))
* **web:** named environment profiles (~/.companion/envs/) ([#50](https://github.com/The-Vibe-Company/companion/issues/50)) ([eaa1a49](https://github.com/The-Vibe-Company/companion/commit/eaa1a497f3be61f2f71f9467e93fa2b65be19095))
* **web:** persist sessions to disk for dev mode resilience ([#45](https://github.com/The-Vibe-Company/companion/issues/45)) ([c943d00](https://github.com/The-Vibe-Company/companion/commit/c943d0047b728854f059e26facde950e08cdfe0c))
* **web:** redesign session list with avatars, auto-reconnect, and git info ([#111](https://github.com/The-Vibe-Company/companion/issues/111)) ([8a7284b](https://github.com/The-Vibe-Company/companion/commit/8a7284b3c08dc301a879924aea133945697b037a))
* **web:** replace CodeMirror editor with unified diff viewer ([#160](https://github.com/The-Vibe-Company/companion/issues/160)) ([f9b6869](https://github.com/The-Vibe-Company/companion/commit/f9b686902011ffd194a118cc1cb022bac71eaa3b))
* **web:** replace folder picker dropdown with fixed-size modal ([#76](https://github.com/The-Vibe-Company/companion/issues/76)) ([979e395](https://github.com/The-Vibe-Company/companion/commit/979e395b530cdb21e6a073ba60e33ea8ac497e2a))
* **web:** session rename persistence + auto-generated titles ([#79](https://github.com/The-Vibe-Company/companion/issues/79)) ([e1dc58c](https://github.com/The-Vibe-Company/companion/commit/e1dc58ce8ab9a619d36f2261cce89b90cfdb70d6))
* **web:** warn when branch is behind remote before session creation ([#127](https://github.com/The-Vibe-Company/companion/issues/127)) ([ef89d5c](https://github.com/The-Vibe-Company/companion/commit/ef89d5c208ca5da006aaa88b78dbd647186fb0df))


### Bug Fixes

* add web/dist to gitignore ([#2](https://github.com/The-Vibe-Company/companion/issues/2)) ([b9ac264](https://github.com/The-Vibe-Company/companion/commit/b9ac264fbb99415517636517e8f503d40fe3253d))
* always update statusLine settings on agent spawn ([#21](https://github.com/The-Vibe-Company/companion/issues/21)) ([71c343c](https://github.com/The-Vibe-Company/companion/commit/71c343cfd29fff3204ad0cc2986ff000d1be5adc))
* auto-accept workspace trust prompt and handle idle in ask() ([#16](https://github.com/The-Vibe-Company/companion/issues/16)) ([ded31b4](https://github.com/The-Vibe-Company/companion/commit/ded31b4cf9900f7ed8c3ff373ef16ae8f1e8a886))
* checkout selected branch when worktree mode is off ([#68](https://github.com/The-Vibe-Company/companion/issues/68)) ([500f3b1](https://github.com/The-Vibe-Company/companion/commit/500f3b112c5ccc646c7965344b5774efe1338377))
* **cli:** auto-update restarts service reliably via explicit systemctl/launchctl ([#208](https://github.com/The-Vibe-Company/companion/issues/208)) ([33fa67e](https://github.com/The-Vibe-Company/companion/commit/33fa67ebd75609b9a7b8700ce67b1dd949663b06))
* **cli:** expose stop/restart in help and add test ([#188](https://github.com/The-Vibe-Company/companion/issues/188)) ([c307525](https://github.com/The-Vibe-Company/companion/commit/c30752545f2137fd7c03525d5bb7f5f8851271d4))
* **cli:** fix Linux systemd service management (start, auto-restart) ([#213](https://github.com/The-Vibe-Company/companion/issues/213)) ([fc1dd65](https://github.com/The-Vibe-Company/companion/commit/fc1dd65a9fd32958d47499af1b35992a0c10fe8e))
* **cli:** refresh systemd unit file on start/restart to prevent restart loops ([#215](https://github.com/The-Vibe-Company/companion/issues/215)) ([35f80d9](https://github.com/The-Vibe-Company/companion/commit/35f80d963b1f0f0feccf7215a9bd4711b4520a12))
* **cli:** resolve binaries via user shell PATH when running as service ([#216](https://github.com/The-Vibe-Company/companion/issues/216)) ([47e4967](https://github.com/The-Vibe-Company/companion/commit/47e4967215a5bfd84c8afc2a86ce42151c73d187))
* **codex:** fix 3 critical bugs in Codex backend integration ([#147](https://github.com/The-Vibe-Company/companion/issues/147)) ([0ec92db](https://github.com/The-Vibe-Company/companion/commit/0ec92db909c7be42f94cc21d2890c9c123702dd7))
* **codex:** handle init failure gracefully and isolate per-session CODEX_HOME ([#210](https://github.com/The-Vibe-Company/companion/issues/210)) ([f4efcea](https://github.com/The-Vibe-Company/companion/commit/f4efceace6c260de92df728335678b7bded3e144))
* make service stop actually stop on macOS and refresh stale update checks ([#192](https://github.com/The-Vibe-Company/companion/issues/192)) ([f608f64](https://github.com/The-Vibe-Company/companion/commit/f608f64887bf78b2cca909aa20bd87e4a897ce94))
* remove vibe alias, update repo URLs to companion ([#30](https://github.com/The-Vibe-Company/companion/issues/30)) ([4f7b47c](https://github.com/The-Vibe-Company/companion/commit/4f7b47cba86c278e89fe81292fea9b8b3e75c035))
* scope permission requests to their session tab ([#35](https://github.com/The-Vibe-Company/companion/issues/35)) ([ef9f41c](https://github.com/The-Vibe-Company/companion/commit/ef9f41c8589e382de1db719984931bc4e91aeb11))
* show pasted images in chat history ([#32](https://github.com/The-Vibe-Company/companion/issues/32)) ([46365be](https://github.com/The-Vibe-Company/companion/commit/46365be45ae8b325100ed296617455c105d4d52e))
* **sidebar:** nest notification toggles behind disclosure ([#207](https://github.com/The-Vibe-Company/companion/issues/207)) ([87e71b8](https://github.com/The-Vibe-Company/companion/commit/87e71b8f5bf3e47c96421bca315ac412934a7dc2))
* **task-panel:** enable scrolling for long MCP sections ([#204](https://github.com/The-Vibe-Company/companion/issues/204)) ([b98abbb](https://github.com/The-Vibe-Company/companion/commit/b98abbbea4355c7e91d4dc322e53e638f4e4c542))
* track all commits in release-please, not just web/ ([#27](https://github.com/The-Vibe-Company/companion/issues/27)) ([d49f649](https://github.com/The-Vibe-Company/companion/commit/d49f64996d02807baf0482ce3c3607ae59f78638))
* use correct secret name NPM_PUBLISH_TOKEN in publish workflow ([e296ab0](https://github.com/The-Vibe-Company/companion/commit/e296ab0fabd6345b1f21c7094ca1f8d6f6af79cb))
* use correct secret name NPM_PUBLISH_TOKEN in publish workflow ([#26](https://github.com/The-Vibe-Company/companion/issues/26)) ([61eed5a](https://github.com/The-Vibe-Company/companion/commit/61eed5addd6e332fac360d9ae8239f1b0f93868e))
* use random suffixes for worktree branch names ([#88](https://github.com/The-Vibe-Company/companion/issues/88)) ([0b79f9a](https://github.com/The-Vibe-Company/companion/commit/0b79f9af172595cb84810b5d4cd65e0ed9c8e23d))
* **web:** always generate unique branch names for worktrees with forceNew ([#131](https://github.com/The-Vibe-Company/companion/issues/131)) ([cd62d4a](https://github.com/The-Vibe-Company/companion/commit/cd62d4ac8fae0b56cdef0ff850eab4a8c707f99b))
* **web:** chat scroll and composer visibility in plan mode ([#55](https://github.com/The-Vibe-Company/companion/issues/55)) ([4cff10c](https://github.com/The-Vibe-Company/companion/commit/4cff10cde297b7142c088584b6dd83060902c526))
* **web:** deduplicate messages on WebSocket reconnection ([#150](https://github.com/The-Vibe-Company/companion/issues/150)) ([a81bb3d](https://github.com/The-Vibe-Company/companion/commit/a81bb3d878957f1f18234a5f9194d1d8064f795c))
* **web:** default folder picker to home directory instead of server cwd ([#122](https://github.com/The-Vibe-Company/companion/issues/122)) ([7b8a4c7](https://github.com/The-Vibe-Company/companion/commit/7b8a4c71f32c68ffcc907269e88b3711c0d5af7a))
* **web:** enable codex web search when internet toggle is on ([#135](https://github.com/The-Vibe-Company/companion/issues/135)) ([8d9f0b0](https://github.com/The-Vibe-Company/companion/commit/8d9f0b002dcafcfc020862cb107777d75fc2580e))
* **web:** fetch and pull selected branch on session create ([#137](https://github.com/The-Vibe-Company/companion/issues/137)) ([9cdbbe1](https://github.com/The-Vibe-Company/companion/commit/9cdbbe1e151f024bd41f60e20c60e2f092ba7014))
* **web:** fix Codex approval policy and Composer mode labels ([#106](https://github.com/The-Vibe-Company/companion/issues/106)) ([fd5c2f1](https://github.com/The-Vibe-Company/companion/commit/fd5c2f15b144eb2ae9ec809fdb6ee19e797dc15a))
* **web:** fix session auto-rename and add blur-to-focus animation ([#86](https://github.com/The-Vibe-Company/companion/issues/86)) ([6d3c91f](https://github.com/The-Vibe-Company/companion/commit/6d3c91f73a65054e2c15727e90ca554af70eed28))
* **web:** fix WritableStream locked race condition in Codex adapter ([b43569d](https://github.com/The-Vibe-Company/companion/commit/b43569dbb3d154a303d60ec6bc2007b5a7bcedea))
* **web:** improve light mode contrast ([#89](https://github.com/The-Vibe-Company/companion/issues/89)) ([7ac7886](https://github.com/The-Vibe-Company/companion/commit/7ac7886fc6305e3ec45698a1c7c91b72a91c7c44))
* **web:** improve responsive design across all components ([#85](https://github.com/The-Vibe-Company/companion/issues/85)) ([0750fbb](https://github.com/The-Vibe-Company/companion/commit/0750fbbbe456d79bc104fdbdaf8f08e8795a3b62))
* **web:** isolate worktree sessions with proper branch-tracking ([#74](https://github.com/The-Vibe-Company/companion/issues/74)) ([764d7a7](https://github.com/The-Vibe-Company/companion/commit/764d7a7f5391a686408a8542421f771da341d5db))
* **web:** polyfill localStorage for Node.js 22+ ([#149](https://github.com/The-Vibe-Company/companion/issues/149)) ([602c684](https://github.com/The-Vibe-Company/companion/commit/602c6841f03677ec3f419860469e39b791968de6))
* **web:** prevent iOS auto-zoom on mobile input focus ([#102](https://github.com/The-Vibe-Company/companion/issues/102)) ([18ee23f](https://github.com/The-Vibe-Company/companion/commit/18ee23f6f1674fbcf5e1be25f8c4e23510bc12b5))
* **web:** prevent mobile keyboard layout shift and iOS zoom on branch selector ([#159](https://github.com/The-Vibe-Company/companion/issues/159)) ([4276afd](https://github.com/The-Vibe-Company/companion/commit/4276afd4390808d9d040555652c80bd1461c45b7))
* **web:** refresh git branch tracking after session start ([#195](https://github.com/The-Vibe-Company/companion/issues/195)) ([c3cb47b](https://github.com/The-Vibe-Company/companion/commit/c3cb47b56257b866b76abbb66709694cb26e0925))
* **web:** resolve [object Object] display for Codex file edit results ([#133](https://github.com/The-Vibe-Company/companion/issues/133)) ([9cc21a7](https://github.com/The-Vibe-Company/companion/commit/9cc21a78064cf07bb90174dd87bbfbd367516c90))
* **web:** resolve original repo root for worktree sessions in sidebar grouping ([#120](https://github.com/The-Vibe-Company/companion/issues/120)) ([8925ac9](https://github.com/The-Vibe-Company/companion/commit/8925ac9f540b3cd2520268539d21b0267b2dadb1))
* **web:** session reconnection with auto-relaunch and persist ([#49](https://github.com/The-Vibe-Company/companion/issues/49)) ([f58e542](https://github.com/The-Vibe-Company/companion/commit/f58e5428847a342069e6790fa7d70f190bc5f396))
* **web:** stable session ordering — sort by creation date only ([#173](https://github.com/The-Vibe-Company/companion/issues/173)) ([05c3a06](https://github.com/The-Vibe-Company/companion/commit/05c3a0652b823c5ca20b233be164a899f9920caf))
* **web:** unset CLAUDECODE env var to prevent CLI nesting guard rejec… ([#181](https://github.com/The-Vibe-Company/companion/issues/181)) ([75e264a](https://github.com/The-Vibe-Company/companion/commit/75e264a0be975dadbf3d56e64b990e0e07b12777))
* **web:** use --resume on CLI relaunch to restore conversation context ([#46](https://github.com/The-Vibe-Company/companion/issues/46)) ([3e2b5bd](https://github.com/The-Vibe-Company/companion/commit/3e2b5bdd39bd265ca5675784227a9f1b4f2a8aa3))

## [0.34.5](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.34.4...the-companion-v0.34.5) (2026-02-13)


### Bug Fixes

* **cli:** fix Linux systemd service management (start, auto-restart) ([#213](https://github.com/The-Vibe-Company/companion/issues/213)) ([fc1dd65](https://github.com/The-Vibe-Company/companion/commit/fc1dd65a9fd32958d47499af1b35992a0c10fe8e))
* **cli:** refresh systemd unit file on start/restart to prevent restart loops ([#215](https://github.com/The-Vibe-Company/companion/issues/215)) ([35f80d9](https://github.com/The-Vibe-Company/companion/commit/35f80d963b1f0f0feccf7215a9bd4711b4520a12))
* **cli:** resolve binaries via user shell PATH when running as service ([#216](https://github.com/The-Vibe-Company/companion/issues/216)) ([47e4967](https://github.com/The-Vibe-Company/companion/commit/47e4967215a5bfd84c8afc2a86ce42151c73d187))

## [0.34.4](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.34.3...the-companion-v0.34.4) (2026-02-13)


### Bug Fixes

* **codex:** handle init failure gracefully and isolate per-session CODEX_HOME ([#210](https://github.com/The-Vibe-Company/companion/issues/210)) ([f4efcea](https://github.com/The-Vibe-Company/companion/commit/f4efceace6c260de92df728335678b7bded3e144))

## [0.34.3](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.34.2...the-companion-v0.34.3) (2026-02-13)


### Bug Fixes

* **cli:** auto-update restarts service reliably via explicit systemctl/launchctl ([#208](https://github.com/The-Vibe-Company/companion/issues/208)) ([33fa67e](https://github.com/The-Vibe-Company/companion/commit/33fa67ebd75609b9a7b8700ce67b1dd949663b06))

## [0.34.2](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.34.1...the-companion-v0.34.2) (2026-02-13)


### Bug Fixes

* **sidebar:** nest notification toggles behind disclosure ([#207](https://github.com/The-Vibe-Company/companion/issues/207)) ([87e71b8](https://github.com/The-Vibe-Company/companion/commit/87e71b8f5bf3e47c96421bca315ac412934a7dc2))

## [0.34.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.34.0...the-companion-v0.34.1) (2026-02-13)


### Bug Fixes

* **task-panel:** enable scrolling for long MCP sections ([#204](https://github.com/The-Vibe-Company/companion/issues/204)) ([b98abbb](https://github.com/The-Vibe-Company/companion/commit/b98abbbea4355c7e91d4dc322e53e638f4e4c542))

## [0.34.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.33.0...the-companion-v0.34.0) (2026-02-13)


### Features

* **cli:** start and stop Companion via daemon service ([#201](https://github.com/The-Vibe-Company/companion/issues/201)) ([39e2b79](https://github.com/The-Vibe-Company/companion/commit/39e2b79a6dbb70e7c7dcaf3ccbaf2116ac26b43a))
* **sidebar:** group sound and alerts under notification ([#203](https://github.com/The-Vibe-Company/companion/issues/203)) ([0077e75](https://github.com/The-Vibe-Company/companion/commit/0077e75208e7505a53db8a829a9480a77b8c3916))

## [0.33.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.32.0...the-companion-v0.33.0) (2026-02-13)


### Features

* **web:** add browser web notifications ([#191](https://github.com/The-Vibe-Company/companion/issues/191)) ([092c59a](https://github.com/The-Vibe-Company/companion/commit/092c59aff620aa2b2eac51903c01ad7cb0c4bc8e))

## [0.32.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.31.0...the-companion-v0.32.0) (2026-02-13)


### Features

* add MCP server management support ([#198](https://github.com/The-Vibe-Company/companion/issues/198)) ([018cf1f](https://github.com/The-Vibe-Company/companion/commit/018cf1f65ea5e281c19a39367f8cccf14ac56c1f))


### Bug Fixes

* **web:** refresh git branch tracking after session start ([#195](https://github.com/The-Vibe-Company/companion/issues/195)) ([c3cb47b](https://github.com/The-Vibe-Company/companion/commit/c3cb47b56257b866b76abbb66709694cb26e0925))

## [0.31.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.30.1...the-companion-v0.31.0) (2026-02-13)


### Features

* **codex:** add offline protocol compatibility guardrails and playground coverage ([#194](https://github.com/The-Vibe-Company/companion/issues/194)) ([bf0a43e](https://github.com/The-Vibe-Company/companion/commit/bf0a43e5fdc791166e76391c0ee1ad3cf18dae10))


### Bug Fixes

* make service stop actually stop on macOS and refresh stale update checks ([#192](https://github.com/The-Vibe-Company/companion/issues/192)) ([f608f64](https://github.com/The-Vibe-Company/companion/commit/f608f64887bf78b2cca909aa20bd87e4a897ce94))

## [0.30.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.30.0...the-companion-v0.30.1) (2026-02-13)


### Bug Fixes

* **cli:** expose stop/restart in help and add test ([#188](https://github.com/The-Vibe-Company/companion/issues/188)) ([c307525](https://github.com/The-Vibe-Company/companion/commit/c30752545f2137fd7c03525d5bb7f5f8851271d4))

## [0.30.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.29.0...the-companion-v0.30.0) (2026-02-13)


### Features

* **cli:** add stop and restart service commands ([#185](https://github.com/The-Vibe-Company/companion/issues/185)) ([04da8e5](https://github.com/The-Vibe-Company/companion/commit/04da8e5a3d3f0e363f662cdd6bca6145eaec479f))

## [0.29.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.28.0...the-companion-v0.29.0) (2026-02-13)


### Features

* **web:** adaptive server-side PR polling with WebSocket push ([#178](https://github.com/The-Vibe-Company/companion/issues/178)) ([57939e4](https://github.com/The-Vibe-Company/companion/commit/57939e4030a4b0e5a7dae39d93c34944e3bdff0f))


### Bug Fixes

* **web:** unset CLAUDECODE env var to prevent CLI nesting guard rejec… ([#181](https://github.com/The-Vibe-Company/companion/issues/181)) ([75e264a](https://github.com/The-Vibe-Company/companion/commit/75e264a0be975dadbf3d56e64b990e0e07b12777))

## [0.28.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.27.1...the-companion-v0.28.0) (2026-02-12)


### Features

* **web:** add embedded terminal in sidebar ([#175](https://github.com/The-Vibe-Company/companion/issues/175)) ([e711c5d](https://github.com/The-Vibe-Company/companion/commit/e711c5d5ef40edfa9c265642383a4c526b9b3ece))

## [0.27.1](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.27.0...the-companion-v0.27.1) (2026-02-12)


### Bug Fixes

* **web:** stable session ordering — sort by creation date only ([#173](https://github.com/The-Vibe-Company/companion/issues/173)) ([05c3a06](https://github.com/The-Vibe-Company/companion/commit/05c3a0652b823c5ca20b233be164a899f9920caf))

## [0.27.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.26.0...the-companion-v0.27.0) (2026-02-12)


### Features

* OpenRouter-based session auto-naming + settings page ([#168](https://github.com/The-Vibe-Company/companion/issues/168)) ([a86b1e7](https://github.com/The-Vibe-Company/companion/commit/a86b1e711ff1c38985bb3d622c6ec372a266637e))
* **web:** add CLAUDE.md editor button in TopBar ([#170](https://github.com/The-Vibe-Company/companion/issues/170)) ([f553b9b](https://github.com/The-Vibe-Company/companion/commit/f553b9b86842f0b47c0bf24b08903e0352b7b078))

## [0.26.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.25.0...the-companion-v0.26.0) (2026-02-12)


### Features

* add Linux systemd support for service install/uninstall ([#169](https://github.com/The-Vibe-Company/companion/issues/169)) ([73fb3f7](https://github.com/The-Vibe-Company/companion/commit/73fb3f721efde79fec50f9c74a4f078f821c35d3))

## [0.25.0](https://github.com/The-Vibe-Company/companion/compare/the-companion-v0.24.0...the-companion-v0.25.0) (2026-02-12)


### Features

* Add permission & plan approval E2E tests ([#6](https://github.com/The-Vibe-Company/companion/issues/6)) ([8590a68](https://github.com/The-Vibe-Company/companion/commit/8590a68657f0a06e94795a179ad4bbedae782c63))
* add release-please for automated npm publishing ([#24](https://github.com/The-Vibe-Company/companion/issues/24)) ([93b24ee](https://github.com/The-Vibe-Company/companion/commit/93b24ee4a12b3f32e81f59a348b25e89aaa86dce))
* allow dev server access over Tailscale/LAN ([#33](https://github.com/The-Vibe-Company/companion/issues/33)) ([9599d7a](https://github.com/The-Vibe-Company/companion/commit/9599d7ad4e2823d51c8fa262e1dcd96eeb056244))
* claude.md update ([7fa4e7a](https://github.com/The-Vibe-Company/companion/commit/7fa4e7adfdc7c409cfeed4e8a11f237ff0572234))
* **cli:** add service install/uninstall and separate dev/prod ports ([#155](https://github.com/The-Vibe-Company/companion/issues/155)) ([a4e5ba6](https://github.com/The-Vibe-Company/companion/commit/a4e5ba6ced2cc8041f61b303b0205f36e50b7594))
* Corriger menu dossier mobile et décalage clavier ([#151](https://github.com/The-Vibe-Company/companion/issues/151)) ([8068925](https://github.com/The-Vibe-Company/companion/commit/8068925f6a5ec5c6b7a40b36398bd4f9be04708d))
* e2e permissions plans ([#9](https://github.com/The-Vibe-Company/companion/issues/9)) ([53b38bf](https://github.com/The-Vibe-Company/companion/commit/53b38bfd4e773454492a3fea10e8db7ffd3fd768))
* Fix Diffs panel for worktree/relative paths and untracked files ([#165](https://github.com/The-Vibe-Company/companion/issues/165)) ([6810643](https://github.com/The-Vibe-Company/companion/commit/681064328d2bf3f4fc5c3a1867abc1536d2d54f3))
* Hide successful no-output command results ([#139](https://github.com/The-Vibe-Company/companion/issues/139)) ([a66e386](https://github.com/The-Vibe-Company/companion/commit/a66e386491e6887c5684cd70f63cc49cac0a64b7))
* **landing:** add marketing landing page for thecompanion.sh ([#128](https://github.com/The-Vibe-Company/companion/issues/128)) ([170b89c](https://github.com/The-Vibe-Company/companion/commit/170b89c72012dfb0ba68239a7665634d65275aa3))
* protocol conformance fixes and improved E2E tests ([#14](https://github.com/The-Vibe-Company/companion/issues/14)) ([51b13b9](https://github.com/The-Vibe-Company/companion/commit/51b13b9d647de6c92881b1abb61161f39152e0ef))
* Redesign README as a landing page with API-first documentation ([#7](https://github.com/The-Vibe-Company/companion/issues/7)) ([a59e1b4](https://github.com/The-Vibe-Company/companion/commit/a59e1b4604baf87faa32af7d62e4846afae49dbe))
* simplified claude() API, unified endpoints, and landing page README ([#12](https://github.com/The-Vibe-Company/companion/issues/12)) ([aa2e535](https://github.com/The-Vibe-Company/companion/commit/aa2e535fe0a83b726ff2a2c08359e55973a9136b))
* The Vibe Companion complete web UI rewrite + npm package ([#23](https://github.com/The-Vibe-Company/companion/issues/23)) ([0bdc77a](https://github.com/The-Vibe-Company/companion/commit/0bdc77a81b21cd9d08ba29ea48844e73df3a1852))
* trigger release for statusline capture ([#19](https://github.com/The-Vibe-Company/companion/issues/19)) ([cedc9df](https://github.com/The-Vibe-Company/companion/commit/cedc9dfb7445344bdb43a1a756f1d2e538e08c76))
* **web:** add Clawd-inspired pixel art logo and favicon ([#70](https://github.com/The-Vibe-Company/companion/issues/70)) ([b3994ef](https://github.com/The-Vibe-Company/companion/commit/b3994eff2eac62c3cf8f40a8c31b720c910a7601))
* **web:** add component playground and ExitPlanMode display ([#36](https://github.com/The-Vibe-Company/companion/issues/36)) ([e958be7](https://github.com/The-Vibe-Company/companion/commit/e958be780f1b6e1a8f65daedbf968cdf6ef47798))
* **web:** add embedded code editor with file tree, changed files tracking, and diff view ([#81](https://github.com/The-Vibe-Company/companion/issues/81)) ([3ed0957](https://github.com/The-Vibe-Company/companion/commit/3ed095790c73edeef911ab4c73d74f1998100c5c))
* **web:** add git worktree support for isolated multi-branch sessions ([#64](https://github.com/The-Vibe-Company/companion/issues/64)) ([fee39d6](https://github.com/The-Vibe-Company/companion/commit/fee39d62986cd99700ba78c84a1f586331955ff8))
* **web:** add GitHub PR status to TaskPanel sidebar ([#166](https://github.com/The-Vibe-Company/companion/issues/166)) ([6ace3b2](https://github.com/The-Vibe-Company/companion/commit/6ace3b2944ec9e9082a11a45fe0798f0f5f41e55))
* **web:** add missing message-flow components to Playground ([#156](https://github.com/The-Vibe-Company/companion/issues/156)) ([ef6c27d](https://github.com/The-Vibe-Company/companion/commit/ef6c27dfa950c11b09394c74c4452c0b02aed8fb))
* **web:** add notification sound on task completion ([#99](https://github.com/The-Vibe-Company/companion/issues/99)) ([337c735](https://github.com/The-Vibe-Company/companion/commit/337c735e8267f076ada4b9ef01632d37376ec2d0))
* **web:** add OpenAI Codex CLI backend integration ([#100](https://github.com/The-Vibe-Company/companion/issues/100)) ([54e3c1a](https://github.com/The-Vibe-Company/companion/commit/54e3c1a2b359719d7983fa9ee857507e1446f505))
* **web:** add per-session usage limits with OAuth refresh and Codex support ([24ebd32](https://github.com/The-Vibe-Company/companion/commit/24ebd32f5ec617290b6b93e8bc76972a3b80d6a9))
* **web:** add permission suggestions and pending permission indicators ([10422c1](https://github.com/The-Vibe-Company/companion/commit/10422c1464b6ad4bc45eb90e6cd9ebbc0ebeac92))
* **web:** add PWA support for mobile home screen install ([#116](https://github.com/The-Vibe-Company/companion/issues/116)) ([85e605f](https://github.com/The-Vibe-Company/companion/commit/85e605fd758ee952e0d5b1dbc6f7065b514844a7))
* **web:** add update-available banner with auto-update for service mode ([#158](https://github.com/The-Vibe-Company/companion/issues/158)) ([727bd7f](https://github.com/The-Vibe-Company/companion/commit/727bd7fbd16557fd63ce41632592c1485e69713c))
* **web:** add usage limits display in session panel ([#97](https://github.com/The-Vibe-Company/companion/issues/97)) ([d29f489](https://github.com/The-Vibe-Company/companion/commit/d29f489ed9951d36ff45ec240410ffd8ffdf05eb))
* **web:** archive sessions instead of deleting them ([#56](https://github.com/The-Vibe-Company/companion/issues/56)) ([489d608](https://github.com/The-Vibe-Company/companion/commit/489d6087fc99b9131386547edaf3bd303a114090))
* **web:** enlarge homepage logo as hero element ([#71](https://github.com/The-Vibe-Company/companion/issues/71)) ([18ead74](https://github.com/The-Vibe-Company/companion/commit/18ead7436d3ebbe9d766754ddb17aa504c63703f))
* **web:** git fetch on branch picker open ([#72](https://github.com/The-Vibe-Company/companion/issues/72)) ([f110405](https://github.com/The-Vibe-Company/companion/commit/f110405edbd0f00454edd65ed72197daf0293182))
* **web:** git info display, folder dropdown fix, dev workflow ([#43](https://github.com/The-Vibe-Company/companion/issues/43)) ([1fe2069](https://github.com/The-Vibe-Company/companion/commit/1fe2069a7db17b410e383f883c934ee1662c2171))
* **web:** git worktree support with branch picker and git pull ([#65](https://github.com/The-Vibe-Company/companion/issues/65)) ([4d0c9c8](https://github.com/The-Vibe-Company/companion/commit/4d0c9c83f4fe13be863313d6c945ce0b671a7f8a))
* **web:** group sidebar sessions by project directory ([#117](https://github.com/The-Vibe-Company/companion/issues/117)) ([deceb59](https://github.com/The-Vibe-Company/companion/commit/deceb599975f53141e9c0bd6c7675437f96978b8))
* **web:** named environment profiles (~/.companion/envs/) ([#50](https://github.com/The-Vibe-Company/companion/issues/50)) ([eaa1a49](https://github.com/The-Vibe-Company/companion/commit/eaa1a497f3be61f2f71f9467e93fa2b65be19095))
* **web:** persist sessions to disk for dev mode resilience ([#45](https://github.com/The-Vibe-Company/companion/issues/45)) ([c943d00](https://github.com/The-Vibe-Company/companion/commit/c943d0047b728854f059e26facde950e08cdfe0c))
* **web:** redesign session list with avatars, auto-reconnect, and git info ([#111](https://github.com/The-Vibe-Company/companion/issues/111)) ([8a7284b](https://github.com/The-Vibe-Company/companion/commit/8a7284b3c08dc301a879924aea133945697b037a))
* **web:** replace CodeMirror editor with unified diff viewer ([#160](https://github.com/The-Vibe-Company/companion/issues/160)) ([f9b6869](https://github.com/The-Vibe-Company/companion/commit/f9b686902011ffd194a118cc1cb022bac71eaa3b))
* **web:** replace folder picker dropdown with fixed-size modal ([#76](https://github.com/The-Vibe-Company/companion/issues/76)) ([979e395](https://github.com/The-Vibe-Company/companion/commit/979e395b530cdb21e6a073ba60e33ea8ac497e2a))
* **web:** session rename persistence + auto-generated titles ([#79](https://github.com/The-Vibe-Company/companion/issues/79)) ([e1dc58c](https://github.com/The-Vibe-Company/companion/commit/e1dc58ce8ab9a619d36f2261cce89b90cfdb70d6))
* **web:** warn when branch is behind remote before session creation ([#127](https://github.com/The-Vibe-Company/companion/issues/127)) ([ef89d5c](https://github.com/The-Vibe-Company/companion/commit/ef89d5c208ca5da006aaa88b78dbd647186fb0df))


### Bug Fixes

* add web/dist to gitignore ([#2](https://github.com/The-Vibe-Company/companion/issues/2)) ([b9ac264](https://github.com/The-Vibe-Company/companion/commit/b9ac264fbb99415517636517e8f503d40fe3253d))
* always update statusLine settings on agent spawn ([#21](https://github.com/The-Vibe-Company/companion/issues/21)) ([71c343c](https://github.com/The-Vibe-Company/companion/commit/71c343cfd29fff3204ad0cc2986ff000d1be5adc))
* auto-accept workspace trust prompt and handle idle in ask() ([#16](https://github.com/The-Vibe-Company/companion/issues/16)) ([ded31b4](https://github.com/The-Vibe-Company/companion/commit/ded31b4cf9900f7ed8c3ff373ef16ae8f1e8a886))
* checkout selected branch when worktree mode is off ([#68](https://github.com/The-Vibe-Company/companion/issues/68)) ([500f3b1](https://github.com/The-Vibe-Company/companion/commit/500f3b112c5ccc646c7965344b5774efe1338377))
* **codex:** fix 3 critical bugs in Codex backend integration ([#147](https://github.com/The-Vibe-Company/companion/issues/147)) ([0ec92db](https://github.com/The-Vibe-Company/companion/commit/0ec92db909c7be42f94cc21d2890c9c123702dd7))
* remove vibe alias, update repo URLs to companion ([#30](https://github.com/The-Vibe-Company/companion/issues/30)) ([4f7b47c](https://github.com/The-Vibe-Company/companion/commit/4f7b47cba86c278e89fe81292fea9b8b3e75c035))
* scope permission requests to their session tab ([#35](https://github.com/The-Vibe-Company/companion/issues/35)) ([ef9f41c](https://github.com/The-Vibe-Company/companion/commit/ef9f41c8589e382de1db719984931bc4e91aeb11))
* show pasted images in chat history ([#32](https://github.com/The-Vibe-Company/companion/issues/32)) ([46365be](https://github.com/The-Vibe-Company/companion/commit/46365be45ae8b325100ed296617455c105d4d52e))
* track all commits in release-please, not just web/ ([#27](https://github.com/The-Vibe-Company/companion/issues/27)) ([d49f649](https://github.com/The-Vibe-Company/companion/commit/d49f64996d02807baf0482ce3c3607ae59f78638))
* use correct secret name NPM_PUBLISH_TOKEN in publish workflow ([e296ab0](https://github.com/The-Vibe-Company/companion/commit/e296ab0fabd6345b1f21c7094ca1f8d6f6af79cb))
* use correct secret name NPM_PUBLISH_TOKEN in publish workflow ([#26](https://github.com/The-Vibe-Company/companion/issues/26)) ([61eed5a](https://github.com/The-Vibe-Company/companion/commit/61eed5addd6e332fac360d9ae8239f1b0f93868e))
* use random suffixes for worktree branch names ([#88](https://github.com/The-Vibe-Company/companion/issues/88)) ([0b79f9a](https://github.com/The-Vibe-Company/companion/commit/0b79f9af172595cb84810b5d4cd65e0ed9c8e23d))
* **web:** always generate unique branch names for worktrees with forceNew ([#131](https://github.com/The-Vibe-Company/companion/issues/131)) ([cd62d4a](https://github.com/The-Vibe-Company/companion/commit/cd62d4ac8fae0b56cdef0ff850eab4a8c707f99b))
* **web:** chat scroll and composer visibility in plan mode ([#55](https://github.com/The-Vibe-Company/companion/issues/55)) ([4cff10c](https://github.com/The-Vibe-Company/companion/commit/4cff10cde297b7142c088584b6dd83060902c526))
* **web:** deduplicate messages on WebSocket reconnection ([#150](https://github.com/The-Vibe-Company/companion/issues/150)) ([a81bb3d](https://github.com/The-Vibe-Company/companion/commit/a81bb3d878957f1f18234a5f9194d1d8064f795c))
* **web:** default folder picker to home directory instead of server cwd ([#122](https://github.com/The-Vibe-Company/companion/issues/122)) ([7b8a4c7](https://github.com/The-Vibe-Company/companion/commit/7b8a4c71f32c68ffcc907269e88b3711c0d5af7a))
* **web:** enable codex web search when internet toggle is on ([#135](https://github.com/The-Vibe-Company/companion/issues/135)) ([8d9f0b0](https://github.com/The-Vibe-Company/companion/commit/8d9f0b002dcafcfc020862cb107777d75fc2580e))
* **web:** fetch and pull selected branch on session create ([#137](https://github.com/The-Vibe-Company/companion/issues/137)) ([9cdbbe1](https://github.com/The-Vibe-Company/companion/commit/9cdbbe1e151f024bd41f60e20c60e2f092ba7014))
* **web:** fix Codex approval policy and Composer mode labels ([#106](https://github.com/The-Vibe-Company/companion/issues/106)) ([fd5c2f1](https://github.com/The-Vibe-Company/companion/commit/fd5c2f15b144eb2ae9ec809fdb6ee19e797dc15a))
* **web:** fix session auto-rename and add blur-to-focus animation ([#86](https://github.com/The-Vibe-Company/companion/issues/86)) ([6d3c91f](https://github.com/The-Vibe-Company/companion/commit/6d3c91f73a65054e2c15727e90ca554af70eed28))
* **web:** fix WritableStream locked race condition in Codex adapter ([b43569d](https://github.com/The-Vibe-Company/companion/commit/b43569dbb3d154a303d60ec6bc2007b5a7bcedea))
* **web:** improve light mode contrast ([#89](https://github.com/The-Vibe-Company/companion/issues/89)) ([7ac7886](https://github.com/The-Vibe-Company/companion/commit/7ac7886fc6305e3ec45698a1c7c91b72a91c7c44))
* **web:** improve responsive design across all components ([#85](https://github.com/The-Vibe-Company/companion/issues/85)) ([0750fbb](https://github.com/The-Vibe-Company/companion/commit/0750fbbbe456d79bc104fdbdaf8f08e8795a3b62))
* **web:** isolate worktree sessions with proper branch-tracking ([#74](https://github.com/The-Vibe-Company/companion/issues/74)) ([764d7a7](https://github.com/The-Vibe-Company/companion/commit/764d7a7f5391a686408a8542421f771da341d5db))
* **web:** polyfill localStorage for Node.js 22+ ([#149](https://github.com/The-Vibe-Company/companion/issues/149)) ([602c684](https://github.com/The-Vibe-Company/companion/commit/602c6841f03677ec3f419860469e39b791968de6))
* **web:** prevent iOS auto-zoom on mobile input focus ([#102](https://github.com/The-Vibe-Company/companion/issues/102)) ([18ee23f](https://github.com/The-Vibe-Company/companion/commit/18ee23f6f1674fbcf5e1be25f8c4e23510bc12b5))
* **web:** prevent mobile keyboard layout shift and iOS zoom on branch selector ([#159](https://github.com/The-Vibe-Company/companion/issues/159)) ([4276afd](https://github.com/The-Vibe-Company/companion/commit/4276afd4390808d9d040555652c80bd1461c45b7))
* **web:** resolve [object Object] display for Codex file edit results ([#133](https://github.com/The-Vibe-Company/companion/issues/133)) ([9cc21a7](https://github.com/The-Vibe-Company/companion/commit/9cc21a78064cf07bb90174dd87bbfbd367516c90))
* **web:** resolve original repo root for worktree sessions in sidebar grouping ([#120](https://github.com/The-Vibe-Company/companion/issues/120)) ([8925ac9](https://github.com/The-Vibe-Company/companion/commit/8925ac9f540b3cd2520268539d21b0267b2dadb1))
* **web:** session reconnection with auto-relaunch and persist ([#49](https://github.com/The-Vibe-Company/companion/issues/49)) ([f58e542](https://github.com/The-Vibe-Company/companion/commit/f58e5428847a342069e6790fa7d70f190bc5f396))
* **web:** use --resume on CLI relaunch to restore conversation context ([#46](https://github.com/The-Vibe-Company/companion/issues/46)) ([3e2b5bd](https://github.com/The-Vibe-Company/companion/commit/3e2b5bdd39bd265ca5675784227a9f1b4f2a8aa3))

## [0.24.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.23.0...the-vibe-companion-v0.24.0) (2026-02-12)


### Features

* Fix Diffs panel for worktree/relative paths and untracked files ([#165](https://github.com/The-Vibe-Company/companion/issues/165)) ([6810643](https://github.com/The-Vibe-Company/companion/commit/681064328d2bf3f4fc5c3a1867abc1536d2d54f3))
* **web:** add GitHub PR status to TaskPanel sidebar ([#166](https://github.com/The-Vibe-Company/companion/issues/166)) ([6ace3b2](https://github.com/The-Vibe-Company/companion/commit/6ace3b2944ec9e9082a11a45fe0798f0f5f41e55))
* **web:** add update-available banner with auto-update for service mode ([#158](https://github.com/The-Vibe-Company/companion/issues/158)) ([727bd7f](https://github.com/The-Vibe-Company/companion/commit/727bd7fbd16557fd63ce41632592c1485e69713c))
* **web:** replace CodeMirror editor with unified diff viewer ([#160](https://github.com/The-Vibe-Company/companion/issues/160)) ([f9b6869](https://github.com/The-Vibe-Company/companion/commit/f9b686902011ffd194a118cc1cb022bac71eaa3b))


### Bug Fixes

* **web:** prevent mobile keyboard layout shift and iOS zoom on branch selector ([#159](https://github.com/The-Vibe-Company/companion/issues/159)) ([4276afd](https://github.com/The-Vibe-Company/companion/commit/4276afd4390808d9d040555652c80bd1461c45b7))

## [0.23.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.22.1...the-vibe-companion-v0.23.0) (2026-02-12)


### Features

* **cli:** add service install/uninstall and separate dev/prod ports ([#155](https://github.com/The-Vibe-Company/companion/issues/155)) ([a4e5ba6](https://github.com/The-Vibe-Company/companion/commit/a4e5ba6ced2cc8041f61b303b0205f36e50b7594))
* **web:** add missing message-flow components to Playground ([#156](https://github.com/The-Vibe-Company/companion/issues/156)) ([ef6c27d](https://github.com/The-Vibe-Company/companion/commit/ef6c27dfa950c11b09394c74c4452c0b02aed8fb))

## [0.22.1](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.22.0...the-vibe-companion-v0.22.1) (2026-02-12)


### Bug Fixes

* **web:** polyfill localStorage for Node.js 22+ ([#149](https://github.com/The-Vibe-Company/companion/issues/149)) ([602c684](https://github.com/The-Vibe-Company/companion/commit/602c6841f03677ec3f419860469e39b791968de6))

## [0.22.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.21.0...the-vibe-companion-v0.22.0) (2026-02-12)


### Features

* Corriger menu dossier mobile et décalage clavier ([#151](https://github.com/The-Vibe-Company/companion/issues/151)) ([8068925](https://github.com/The-Vibe-Company/companion/commit/8068925f6a5ec5c6b7a40b36398bd4f9be04708d))


### Bug Fixes

* **codex:** fix 3 critical bugs in Codex backend integration ([#147](https://github.com/The-Vibe-Company/companion/issues/147)) ([0ec92db](https://github.com/The-Vibe-Company/companion/commit/0ec92db909c7be42f94cc21d2890c9c123702dd7))
* **web:** deduplicate messages on WebSocket reconnection ([#150](https://github.com/The-Vibe-Company/companion/issues/150)) ([a81bb3d](https://github.com/The-Vibe-Company/companion/commit/a81bb3d878957f1f18234a5f9194d1d8064f795c))

## [0.21.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.20.3...the-vibe-companion-v0.21.0) (2026-02-11)


### Features

* Hide successful no-output command results ([#139](https://github.com/The-Vibe-Company/companion/issues/139)) ([a66e386](https://github.com/The-Vibe-Company/companion/commit/a66e386491e6887c5684cd70f63cc49cac0a64b7))

## [0.20.3](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.20.2...the-vibe-companion-v0.20.3) (2026-02-11)


### Bug Fixes

* **web:** enable codex web search when internet toggle is on ([#135](https://github.com/The-Vibe-Company/companion/issues/135)) ([8d9f0b0](https://github.com/The-Vibe-Company/companion/commit/8d9f0b002dcafcfc020862cb107777d75fc2580e))
* **web:** fetch and pull selected branch on session create ([#137](https://github.com/The-Vibe-Company/companion/issues/137)) ([9cdbbe1](https://github.com/The-Vibe-Company/companion/commit/9cdbbe1e151f024bd41f60e20c60e2f092ba7014))

## [0.20.2](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.20.1...the-vibe-companion-v0.20.2) (2026-02-11)


### Bug Fixes

* **web:** resolve [object Object] display for Codex file edit results ([#133](https://github.com/The-Vibe-Company/companion/issues/133)) ([9cc21a7](https://github.com/The-Vibe-Company/companion/commit/9cc21a78064cf07bb90174dd87bbfbd367516c90))

## [0.20.1](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.20.0...the-vibe-companion-v0.20.1) (2026-02-11)


### Bug Fixes

* **web:** always generate unique branch names for worktrees with forceNew ([#131](https://github.com/The-Vibe-Company/companion/issues/131)) ([cd62d4a](https://github.com/The-Vibe-Company/companion/commit/cd62d4ac8fae0b56cdef0ff850eab4a8c707f99b))

## [0.20.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.19.1...the-vibe-companion-v0.20.0) (2026-02-11)


### Features

* **landing:** add marketing landing page for thecompanion.sh ([#128](https://github.com/The-Vibe-Company/companion/issues/128)) ([170b89c](https://github.com/The-Vibe-Company/companion/commit/170b89c72012dfb0ba68239a7665634d65275aa3))
* **web:** warn when branch is behind remote before session creation ([#127](https://github.com/The-Vibe-Company/companion/issues/127)) ([ef89d5c](https://github.com/The-Vibe-Company/companion/commit/ef89d5c208ca5da006aaa88b78dbd647186fb0df))

## [0.19.1](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.19.0...the-vibe-companion-v0.19.1) (2026-02-11)


### Bug Fixes

* **web:** default folder picker to home directory instead of server cwd ([#122](https://github.com/The-Vibe-Company/companion/issues/122)) ([7b8a4c7](https://github.com/The-Vibe-Company/companion/commit/7b8a4c71f32c68ffcc907269e88b3711c0d5af7a))

## [0.19.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.18.1...the-vibe-companion-v0.19.0) (2026-02-11)


### Features

* **web:** add PWA support for mobile home screen install ([#116](https://github.com/The-Vibe-Company/companion/issues/116)) ([85e605f](https://github.com/The-Vibe-Company/companion/commit/85e605fd758ee952e0d5b1dbc6f7065b514844a7))

## [0.18.1](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.18.0...the-vibe-companion-v0.18.1) (2026-02-11)


### Bug Fixes

* **web:** resolve original repo root for worktree sessions in sidebar grouping ([#120](https://github.com/The-Vibe-Company/companion/issues/120)) ([8925ac9](https://github.com/The-Vibe-Company/companion/commit/8925ac9f540b3cd2520268539d21b0267b2dadb1))

## [0.18.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.17.1...the-vibe-companion-v0.18.0) (2026-02-11)


### Features

* **web:** group sidebar sessions by project directory ([#117](https://github.com/The-Vibe-Company/companion/issues/117)) ([deceb59](https://github.com/The-Vibe-Company/companion/commit/deceb599975f53141e9c0bd6c7675437f96978b8))
* **web:** redesign session list with avatars, auto-reconnect, and git info ([#111](https://github.com/The-Vibe-Company/companion/issues/111)) ([8a7284b](https://github.com/The-Vibe-Company/companion/commit/8a7284b3c08dc301a879924aea133945697b037a))

## [0.17.1](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.17.0...the-vibe-companion-v0.17.1) (2026-02-11)


### Bug Fixes

* **web:** prevent iOS auto-zoom on mobile input focus ([#102](https://github.com/The-Vibe-Company/companion/issues/102)) ([18ee23f](https://github.com/The-Vibe-Company/companion/commit/18ee23f6f1674fbcf5e1be25f8c4e23510bc12b5))

## [0.17.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.16.0...the-vibe-companion-v0.17.0) (2026-02-11)


### Features

* **web:** add per-session usage limits with OAuth refresh and Codex support ([24ebd32](https://github.com/The-Vibe-Company/companion/commit/24ebd32f5ec617290b6b93e8bc76972a3b80d6a9))


### Bug Fixes

* **web:** fix WritableStream locked race condition in Codex adapter ([b43569d](https://github.com/The-Vibe-Company/companion/commit/b43569dbb3d154a303d60ec6bc2007b5a7bcedea))

## [0.16.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.15.0...the-vibe-companion-v0.16.0) (2026-02-11)


### Features

* **web:** add usage limits display in session panel ([#97](https://github.com/The-Vibe-Company/companion/issues/97)) ([d29f489](https://github.com/The-Vibe-Company/companion/commit/d29f489ed9951d36ff45ec240410ffd8ffdf05eb))


### Bug Fixes

* **web:** fix Codex approval policy and Composer mode labels ([#106](https://github.com/The-Vibe-Company/companion/issues/106)) ([fd5c2f1](https://github.com/The-Vibe-Company/companion/commit/fd5c2f15b144eb2ae9ec809fdb6ee19e797dc15a))

## [0.15.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.14.1...the-vibe-companion-v0.15.0) (2026-02-10)


### Features

* **web:** add notification sound on task completion ([#99](https://github.com/The-Vibe-Company/companion/issues/99)) ([337c735](https://github.com/The-Vibe-Company/companion/commit/337c735e8267f076ada4b9ef01632d37376ec2d0))
* **web:** add OpenAI Codex CLI backend integration ([#100](https://github.com/The-Vibe-Company/companion/issues/100)) ([54e3c1a](https://github.com/The-Vibe-Company/companion/commit/54e3c1a2b359719d7983fa9ee857507e1446f505))


### Bug Fixes

* use random suffixes for worktree branch names ([#88](https://github.com/The-Vibe-Company/companion/issues/88)) ([0b79f9a](https://github.com/The-Vibe-Company/companion/commit/0b79f9af172595cb84810b5d4cd65e0ed9c8e23d))
* **web:** improve light mode contrast ([#89](https://github.com/The-Vibe-Company/companion/issues/89)) ([7ac7886](https://github.com/The-Vibe-Company/companion/commit/7ac7886fc6305e3ec45698a1c7c91b72a91c7c44))

## [0.14.1](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.14.0...the-vibe-companion-v0.14.1) (2026-02-10)


### Bug Fixes

* **web:** fix session auto-rename and add blur-to-focus animation ([#86](https://github.com/The-Vibe-Company/companion/issues/86)) ([6d3c91f](https://github.com/The-Vibe-Company/companion/commit/6d3c91f73a65054e2c15727e90ca554af70eed28))
* **web:** improve responsive design across all components ([#85](https://github.com/The-Vibe-Company/companion/issues/85)) ([0750fbb](https://github.com/The-Vibe-Company/companion/commit/0750fbbbe456d79bc104fdbdaf8f08e8795a3b62))

## [0.14.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.13.0...the-vibe-companion-v0.14.0) (2026-02-10)


### Features

* **web:** add embedded code editor with file tree, changed files tracking, and diff view ([#81](https://github.com/The-Vibe-Company/companion/issues/81)) ([3ed0957](https://github.com/The-Vibe-Company/companion/commit/3ed095790c73edeef911ab4c73d74f1998100c5c))
* **web:** session rename persistence + auto-generated titles ([#79](https://github.com/The-Vibe-Company/companion/issues/79)) ([e1dc58c](https://github.com/The-Vibe-Company/companion/commit/e1dc58ce8ab9a619d36f2261cce89b90cfdb70d6))

## [0.13.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.12.1...the-vibe-companion-v0.13.0) (2026-02-10)


### Features

* **web:** replace folder picker dropdown with fixed-size modal ([#76](https://github.com/The-Vibe-Company/companion/issues/76)) ([979e395](https://github.com/The-Vibe-Company/companion/commit/979e395b530cdb21e6a073ba60e33ea8ac497e2a))

## [0.12.1](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.12.0...the-vibe-companion-v0.12.1) (2026-02-10)


### Bug Fixes

* **web:** isolate worktree sessions with proper branch-tracking ([#74](https://github.com/The-Vibe-Company/companion/issues/74)) ([764d7a7](https://github.com/The-Vibe-Company/companion/commit/764d7a7f5391a686408a8542421f771da341d5db))

## [0.12.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.11.0...the-vibe-companion-v0.12.0) (2026-02-10)


### Features

* **web:** git fetch on branch picker open ([#72](https://github.com/The-Vibe-Company/companion/issues/72)) ([f110405](https://github.com/The-Vibe-Company/companion/commit/f110405edbd0f00454edd65ed72197daf0293182))

## [0.11.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.10.0...the-vibe-companion-v0.11.0) (2026-02-10)


### Features

* **web:** add Clawd-inspired pixel art logo and favicon ([#70](https://github.com/The-Vibe-Company/companion/issues/70)) ([b3994ef](https://github.com/The-Vibe-Company/companion/commit/b3994eff2eac62c3cf8f40a8c31b720c910a7601))
* **web:** enlarge homepage logo as hero element ([#71](https://github.com/The-Vibe-Company/companion/issues/71)) ([18ead74](https://github.com/The-Vibe-Company/companion/commit/18ead7436d3ebbe9d766754ddb17aa504c63703f))


### Bug Fixes

* checkout selected branch when worktree mode is off ([#68](https://github.com/The-Vibe-Company/companion/issues/68)) ([500f3b1](https://github.com/The-Vibe-Company/companion/commit/500f3b112c5ccc646c7965344b5774efe1338377))

## [0.10.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.9.0...the-vibe-companion-v0.10.0) (2026-02-10)


### Features

* **web:** git worktree support with branch picker and git pull ([#65](https://github.com/The-Vibe-Company/companion/issues/65)) ([4d0c9c8](https://github.com/The-Vibe-Company/companion/commit/4d0c9c83f4fe13be863313d6c945ce0b671a7f8a))

## [0.9.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.8.1...the-vibe-companion-v0.9.0) (2026-02-10)


### Features

* claude.md update ([7fa4e7a](https://github.com/The-Vibe-Company/companion/commit/7fa4e7adfdc7c409cfeed4e8a11f237ff0572234))
* **web:** add git worktree support for isolated multi-branch sessions ([#64](https://github.com/The-Vibe-Company/companion/issues/64)) ([fee39d6](https://github.com/The-Vibe-Company/companion/commit/fee39d62986cd99700ba78c84a1f586331955ff8))

## [0.8.1](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.8.0...the-vibe-companion-v0.8.1) (2026-02-10)


### Bug Fixes

* **web:** chat scroll and composer visibility in plan mode ([#55](https://github.com/The-Vibe-Company/companion/issues/55)) ([4cff10c](https://github.com/The-Vibe-Company/companion/commit/4cff10cde297b7142c088584b6dd83060902c526))

## [0.8.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.7.0...the-vibe-companion-v0.8.0) (2026-02-10)


### Features

* **web:** archive sessions instead of deleting them ([#56](https://github.com/The-Vibe-Company/companion/issues/56)) ([489d608](https://github.com/The-Vibe-Company/companion/commit/489d6087fc99b9131386547edaf3bd303a114090))

## [0.7.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.6.1...the-vibe-companion-v0.7.0) (2026-02-10)


### Features

* **web:** named environment profiles (~/.companion/envs/) ([#50](https://github.com/The-Vibe-Company/companion/issues/50)) ([eaa1a49](https://github.com/The-Vibe-Company/companion/commit/eaa1a497f3be61f2f71f9467e93fa2b65be19095))

## [0.6.1](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.6.0...the-vibe-companion-v0.6.1) (2026-02-10)


### Bug Fixes

* **web:** session reconnection with auto-relaunch and persist ([#49](https://github.com/The-Vibe-Company/companion/issues/49)) ([f58e542](https://github.com/The-Vibe-Company/companion/commit/f58e5428847a342069e6790fa7d70f190bc5f396))
* **web:** use --resume on CLI relaunch to restore conversation context ([#46](https://github.com/The-Vibe-Company/companion/issues/46)) ([3e2b5bd](https://github.com/The-Vibe-Company/companion/commit/3e2b5bdd39bd265ca5675784227a9f1b4f2a8aa3))

## [0.6.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.5.0...the-vibe-companion-v0.6.0) (2026-02-10)


### Features

* **web:** git info display, folder dropdown fix, dev workflow ([#43](https://github.com/The-Vibe-Company/companion/issues/43)) ([1fe2069](https://github.com/The-Vibe-Company/companion/commit/1fe2069a7db17b410e383f883c934ee1662c2171))
* **web:** persist sessions to disk for dev mode resilience ([#45](https://github.com/The-Vibe-Company/companion/issues/45)) ([c943d00](https://github.com/The-Vibe-Company/companion/commit/c943d0047b728854f059e26facde950e08cdfe0c))

## [0.5.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.4.0...the-vibe-companion-v0.5.0) (2026-02-09)


### Features

* **web:** add permission suggestions and pending permission indicators ([10422c1](https://github.com/The-Vibe-Company/companion/commit/10422c1464b6ad4bc45eb90e6cd9ebbc0ebeac92))

## [0.4.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.3.0...the-vibe-companion-v0.4.0) (2026-02-09)


### Features

* **web:** add component playground and ExitPlanMode display ([#36](https://github.com/The-Vibe-Company/companion/issues/36)) ([e958be7](https://github.com/The-Vibe-Company/companion/commit/e958be780f1b6e1a8f65daedbf968cdf6ef47798))

## [0.3.0](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.2.2...the-vibe-companion-v0.3.0) (2026-02-09)


### Features

* allow dev server access over Tailscale/LAN ([#33](https://github.com/The-Vibe-Company/companion/issues/33)) ([9599d7a](https://github.com/The-Vibe-Company/companion/commit/9599d7ad4e2823d51c8fa262e1dcd96eeb056244))


### Bug Fixes

* scope permission requests to their session tab ([#35](https://github.com/The-Vibe-Company/companion/issues/35)) ([ef9f41c](https://github.com/The-Vibe-Company/companion/commit/ef9f41c8589e382de1db719984931bc4e91aeb11))

## [0.2.2](https://github.com/The-Vibe-Company/companion/compare/the-vibe-companion-v0.2.1...the-vibe-companion-v0.2.2) (2026-02-09)


### Bug Fixes

* remove vibe alias, update repo URLs to companion ([#30](https://github.com/The-Vibe-Company/companion/issues/30)) ([4f7b47c](https://github.com/The-Vibe-Company/companion/commit/4f7b47cba86c278e89fe81292fea9b8b3e75c035))
* show pasted images in chat history ([#32](https://github.com/The-Vibe-Company/companion/issues/32)) ([46365be](https://github.com/The-Vibe-Company/companion/commit/46365be45ae8b325100ed296617455c105d4d52e))

## [0.2.1](https://github.com/The-Vibe-Company/claude-code-controller/compare/the-vibe-companion-v0.2.0...the-vibe-companion-v0.2.1) (2026-02-09)


### Bug Fixes

* track all commits in release-please, not just web/ ([#27](https://github.com/The-Vibe-Company/claude-code-controller/issues/27)) ([d49f649](https://github.com/The-Vibe-Company/claude-code-controller/commit/d49f64996d02807baf0482ce3c3607ae59f78638))
* use correct secret name NPM_PUBLISH_TOKEN in publish workflow ([e296ab0](https://github.com/The-Vibe-Company/claude-code-controller/commit/e296ab0fabd6345b1f21c7094ca1f8d6f6af79cb))
* use correct secret name NPM_PUBLISH_TOKEN in publish workflow ([#26](https://github.com/The-Vibe-Company/claude-code-controller/issues/26)) ([61eed5a](https://github.com/The-Vibe-Company/claude-code-controller/commit/61eed5addd6e332fac360d9ae8239f1b0f93868e))
