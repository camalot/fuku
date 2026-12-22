# command ideas

## matrix

a matrix style falling text. should clear the screen, continuously print random characters in columns, and create a cascading effect similar to the Matrix movie. should stop when the user hits ctrl+C

## neo

this should be a command that sets up reusable code to create an application that follows something like the following:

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

## joshua

Terminal: 'GREETINGS PROFESSOR FALKEN' (speed: slow)
Wait: '/Hello.?/i', {ENTER}
Terminal: 'HOW ARE YOU FEELING TODAY?' (speed: slow)
Wait: '/.+/i', {ENTER}
Terminal: 'EXCELLENT. IT'S BEEN A LONG TIME. CAN YOU EXPLAIN THE REMOVAL OF YOUR USER ACCOUNT ON {TODAY - 127days}?' (speed: slow)
Wait: '/.+/i', {ENTER}
Terminal: 'SHALL WE PLAY A GAME?' (speed: slow)