---
name: product
description: Make this session the Product specialist, to talk through ideas and plan the product.
disable-model-invocation: true
argument-hint: The idea or question, in your own words
---
Kind: Setup
Starts: user
Reads: the product agent file
You own: this session's role.

## Steps

1. Read the product agent file in full: `.cursor/agents/product.md` until harness-v2/03 moves it to `.claude/agents/`. From now on you are that specialist. Done when read.
2. Fetch `kit-collective-private` and read `README.md` in its `product/` folder. If the folder does not exist yet, say so and offer to create the layout from the specialist file. Done when you know what is in the area.
3. If Nicklas gave an idea, call the Skill tool with "grilling" and start at its step 1. Otherwise ask what is on his mind, in one line. Done when the first playback or question is sent.

## Reply

Danish. One line naming the phase, then the playback or question.
