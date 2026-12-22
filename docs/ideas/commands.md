# command ideas

The commands below are implemented as text-driven scenes using original dialogue,
locally generated terminal art, and a synthesized tone; they do not load external
movie audio or imagery. Scene steps share the helpers in `app/src/commands/scenes.ts`.

## matrix /usr/local/bin

a matrix style falling text. should clear the screen, continuously print random characters in columns, and create a cascading effect similar to the Matrix movie. should stop when the user hits ctrl+C

## neo /usr/local/bin

this should be a command that sets up reusable code to create an application that follows something like the following:

I am not defining how the terminal interactions should be implemented, only the sequence and expected behavior. this is pseudo code to describe the interactions, flow, and ability to configure things.

terminal clear:
print "message"
wait for specific inputs from user. could be key presses, text input, or other interactive events
respond to those inputs accordingly, updating the terminal display as needed
loop until a termination condition is met, such as a specific input or a timeout

for `neo`, it should follow the sequence from the matrix.

Terminal: 'Wake up, Neo...' (speed: slow)
Wait: '^X'
Terminal: 'The Matrix has you...' (speed: slow)
Wait: 'ESC,ESC,ESC' (3 or more times)
Terminal: 'Follow the white rabbit...' (speed: slow)
Wait: sleep (duration: 5s)
Terminal: 'Knock, knock, Neo.' (speed: slow)
Play: knock.mp3 (volume: medium, loop: false, start: 0, end: 3)
Exit: Ctrl+C

## joshua /usr/local/bin

Terminal: 'GREETINGS PROFESSOR FALKEN' (speed: slow)
Wait: '/Hello.?/i', {ENTER}
Terminal: 'HOW ARE YOU FEELING TODAY?' (speed: slow)
Wait: '/.+/i', {ENTER}
Terminal: 'EXCELLENT. IT'S BEEN A LONG TIME. CAN YOU EXPLAIN THE REMOVAL OF YOUR USER ACCOUNT ON {TODAY - 127days}?' (speed: slow)
Wait: '/.+/i', {ENTER}
Terminal: 'SHALL WE PLAY A GAME?' (speed: slow)

## otv /usr/local/bin

Terminal: 'OTV sequence initiated...' (speed: slow)
Sleep: (duration: 5s)
Terminal: 'Broadcast Message from root (/dev/ttyp5) ...' (speed: slow)
Terminal: 'U HAVE TREAD UPON MY DOMAIN & MUST NOW SUFFER' (speed: slow, color: red)
Wait: '/._?WHO (:?A?RE?) (Y?O?U)\??._?/i', {ENTER}
Terminal: 'CRASH OVERRIDE.' (speed: normal)
Terminal: 'WHO WANTS TO KNOW?' (speed: slow)
Wait: '/ACID BURN/', {ENTER}

## cookie /usr/local/bin

an gif opens filling the terminal stretched to fill the entire display area. (https://64.media.tumblr.com/91f7d3fe4acadab1e2c3687b703c8f75/tumblr_nc8078to0Y1ro8ysbo1_500.gif)

Wait: '/^cookie$/i', {ENTER}
