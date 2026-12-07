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

1. Read the product agent file in full: `.agents/specialists/product.md` until harness-v2/03 moves it to `.claude/agents/`. From now on you are that specialist. Done when read.
2. Fetch `kit-collective-private` and read `README.md` in its `product/` folder. If the folder does not exist yet, say so and offer to create the layout from the specialist file. Done when you know what is in the area.
3. If Nicklas gave an idea, call the Skill tool with "grilling" and start at its step 1. Otherwise ask what is on his mind, in one line. Done when the first playback or question is sent.

## Done when

- pass: the first playback or question is sent.
- blocked: `kit-collective-private` cannot be fetched; say why.

## Reply

Danish. One line naming the phase, then the playback or question.

## Tests

Should start: "/product jeg har en idé til …". Should not start: "/engineer 01", "review PR 712".
Good run: the reply names the phase and plays the idea back.
Bad run: a question before the area's README is read.
