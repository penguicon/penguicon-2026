# Website Content Editing Guide

This guide will help you edit the content on this website using VS Code. You don't need to be a programmer to follow these instructions!

## What This Website Is

This is a static website built with Eleventy (11ty). The content is written in Markdown files, which are simple text files that get converted into web pages. You'll be editing these Markdown files to update the website content.

## One-Time Setup

### 1. Install Required Software

1. **Install VS Code**: Download from [https://code.visualstudio.com/](https://code.visualstudio.com/)
2. **Install Git**: Download from [https://git-scm.com/download](https://git-scm.com/download)
3. **Install Node.js**: Download from [https://nodejs.org/](https://nodejs.org/) (choose the LTS version)

### 2. Set Up Git with Your Identity

Open Terminal (on Mac) or Command Prompt (on Windows) and run these commands (replace with your actual name and email):

```bash
git config --global user.name "Your Full Name"
git config --global user.email "your.email@example.com"
```

### 3. Clone the Repository

1. Open VS Code
2. Press `Ctrl+Shift+P` (Windows/Linux) or `Cmd+Shift+P` (Mac) to open the Command Palette
3. Type "Git: Clone" and select it
4. Paste the repository URL when prompted
5. Choose a folder on your computer where you want to save the project
6. When prompted, click "Open" to open the project in VS Code

### 4. Install Project Dependencies

1. In VS Code, open the Terminal by going to `Terminal > New Terminal`
2. Run this command:
   ```bash
   npm install
   ```
   Wait for it to finish installing all the required packages.

## Daily Workflow: Editing Content

### Starting Your Work Session

1. **Open the project in VS Code** (if not already open)
2. **Pull the latest changes** to make sure you have the most recent version:
   - Open Terminal in VS Code (`Terminal > New Terminal`)
   - Run: `git pull`

### Editing Content

1. **Find the file you want to edit**:
   - Most content files are in the `src/pages/` folder
   - Blog posts are in `src/blog/posts/`
   - These files end with `.md` (Markdown) or `.njk` (Nunjucks template)

2. **Edit the file**:
   - Click on the file in the Explorer panel (left side)
   - Make your changes in the editor
   - Save the file (`Ctrl+S` or `Cmd+S`)

### Markdown Basics

Markdown is a simple way to format text. Here are the basics:

```markdown
# This is a heading
## This is a smaller heading
### This is an even smaller heading

This is regular text.

**This text is bold**
*This text is italic*

- This is a bullet point
- Another bullet point

[This is a link](https://example.com)

![This is an image](path/to/image.jpg)
```

### Preview Your Changes (Optional)

To see how your changes will look on the website:

1. In Terminal, run: `npm run serve`
2. Open your web browser and go to `http://localhost:8080`
3. You'll see the website with your changes
4. To stop the preview, press `Ctrl+C` in the Terminal

### Saving Your Changes to Git

After you've made your edits:

1. **Stage your changes**:
   - Go to the Source Control panel (click the branch icon on the left sidebar)
   - You'll see a list of files you've changed
   - Click the `+` button next to each file you want to save (or click `+` next to "Changes" to add all files)

2. **Commit your changes**:
   - Type a brief description of what you changed in the message box at the top
   - Examples: "Updated contact page", "Added new blog post", "Fixed typo on about page"
   - Press `Ctrl+Enter` (Windows/Linux) or `Cmd+Enter` (Mac) to commit

3. **Push your changes**:
   - Click the "Sync Changes" button (or the circular arrows icon)
   - This uploads your changes to the shared repository

## Important Files and Folders

- `src/pages/` - Main website pages (About, Contact, etc.)
- `src/blog/posts/` - Blog posts
- `src/img/` - Images used on the website
- `src/_includes/layouts/` - Page templates (you probably won't need to edit these)

## Troubleshooting

### If Git asks for your username/password

- You might need to set up authentication with GitHub
- Ask for help with setting up a Personal Access Token

### If you see merge conflicts

- This happens when someone else changed the same file you're working on
- Don't panic! Ask for help resolving the conflict

### If something breaks

- You can always undo your last commit by running: `git reset --soft HEAD~1`
- Or ask for help!

## Getting Help

- If you're stuck, don't hesitate to ask for help
- Include screenshots of any error messages you see
- Mention which file you were trying to edit and what you were trying to do

## Quick Reference

### Start working

1. Open VS Code
2. Open Terminal
3. Run `git pull`

### Edit content

1. Find file in `src/pages/` or `src/blog/posts/`
2. Make changes
3. Save file

### Save changes

1. Go to Source Control
2. Add files with `+`
3. Write commit message
4. Press Ctrl+Enter
5. Click "Sync Changes"

### Preview site

1. Run `npm run serve` in Terminal
2. Open <http://localhost:8080>

Remember: You can't break anything permanently! Git keeps a history of all changes, so we can always undo if needed.