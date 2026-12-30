<?php
/**
 * Plugin Name: Asikko Tickets
 * Plugin URI: https://asikko.com/features/website-embed
 * Description: Sell Asikko event tickets on your WordPress site. Paste the code from your Asikko dashboard, then add the shortcode in Elementor or any page builder.
 * Version: 1.0.0
 * Requires at least: 6.0
 * Requires PHP: 7.4
 * Author: Asikko
 * License: GPL-2.0-or-later
 * Text Domain: asikko-tickets
 */

if (!defined('ABSPATH')) {
    exit;
}

const ASIKKO_TICKETS_OPTION = 'asikko_tickets_embeds';
const ASIKKO_TICKETS_PAGE   = 'asikko-tickets';

/** Asikko origin the embed script and forms are served from. */
function asikko_tickets_base_url(): string
{
    return untrailingslashit((string) apply_filters('asikko_tickets_base_url', 'https://asikko.com'));
}

function asikko_tickets_is_valid_id(string $id): bool
{
    return (bool) preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i', $id);
}

/** Only links to the Asikko host itself (or its www form) are stored. */
function asikko_tickets_is_asikko_url(string $url): bool
{
    $parts = wp_parse_url($url);
    $base_host = (string) wp_parse_url(asikko_tickets_base_url(), PHP_URL_HOST);
    if (!is_array($parts) || ($parts['scheme'] ?? '') !== 'https' || $base_host === '') {
        return false;
    }
    $host = strtolower((string) ($parts['host'] ?? ''));
    return $host === $base_host || $host === 'www.' . $base_host;
}

/**
 * Accepts the two-line code copied from the Asikko dashboard, or a bare embed ID.
 * Returns ['id' => ..., 'href' => ...] or null when nothing usable is found.
 */
function asikko_tickets_parse_code(string $input): ?array
{
    $input = trim($input);

    if (asikko_tickets_is_valid_id($input)) {
        return ['id' => strtolower($input), 'href' => ''];
    }

    if (!preg_match('/data-asikko-embed\s*=\s*["\']([0-9a-f-]{36})["\']/i', $input, $m)) {
        return null;
    }
    $id = strtolower($m[1]);
    if (!asikko_tickets_is_valid_id($id)) {
        return null;
    }

    $href = '';
    if (preg_match('/<a\b[^>]*\bhref\s*=\s*["\']([^"\']+)["\']/i', $input, $a)) {
        $candidate = esc_url_raw(html_entity_decode($a[1], ENT_QUOTES));
        if ($candidate !== '' && asikko_tickets_is_asikko_url($candidate)) {
            $href = $candidate;
        }
    }

    return ['id' => $id, 'href' => $href];
}

/** @return array<string, array{label: string, href: string, added: int}> */
function asikko_tickets_saved(): array
{
    $saved = get_option(ASIKKO_TICKETS_OPTION, []);
    return is_array($saved) ? $saved : [];
}

/* ---------------------------------------------------------------------------
 * Shortcode: [asikko_embed id="..."]
 * ------------------------------------------------------------------------ */

function asikko_tickets_shortcode($atts): string
{
    $atts = shortcode_atts(['id' => ''], (array) $atts, 'asikko_embed');
    $id = strtolower(trim((string) $atts['id']));

    if (!asikko_tickets_is_valid_id($id)) {
        return current_user_can('manage_options')
            ? '<p><strong>Asikko:</strong> ' . esc_html__('this shortcode needs a valid id, e.g. [asikko_embed id="..."].', 'asikko-tickets') . '</p>'
            : '';
    }

    $base = asikko_tickets_base_url();
    wp_enqueue_script(
        'asikko-embed',
        $base . '/embed/v1.js',
        [],
        null,
        ['in_footer' => true, 'strategy' => 'async']
    );

    $saved = asikko_tickets_saved();
    $href = (string) ($saved[$id]['href'] ?? '');
    if ($href === '') {
        $href = $base . '/';
    }

    // Same markup as the dashboard code. The script finds this element and
    // swaps the link for the ticket form once the form is ready.
    return sprintf(
        '<div data-asikko-embed="%1$s"><a href="%2$s">%3$s</a></div>',
        esc_attr($id),
        esc_url($href),
        esc_html__('Get tickets on Asikko', 'asikko-tickets')
    );
}
add_shortcode('asikko_embed', 'asikko_tickets_shortcode');

/* ---------------------------------------------------------------------------
 * Admin: Settings > Asikko Tickets
 * ------------------------------------------------------------------------ */

add_action('admin_menu', static function (): void {
    add_options_page(
        __('Asikko Tickets', 'asikko-tickets'),
        __('Asikko Tickets', 'asikko-tickets'),
        'manage_options',
        ASIKKO_TICKETS_PAGE,
        'asikko_tickets_render_page'
    );
});

function asikko_tickets_redirect(string $msg, string $id = ''): void
{
    $args = ['page' => ASIKKO_TICKETS_PAGE, 'msg' => $msg];
    if ($id !== '') {
        $args['id'] = $id;
    }
    wp_safe_redirect(add_query_arg($args, admin_url('options-general.php')));
    exit;
}

add_action('admin_post_asikko_tickets_save', 'asikko_tickets_handle_save');
function asikko_tickets_handle_save(): void
{
    check_admin_referer('asikko_tickets_save');
    if (!current_user_can('manage_options')) {
        wp_die(esc_html__('You are not allowed to do that.', 'asikko-tickets'), 403);
    }

    $code = (string) wp_unslash($_POST['embed_code'] ?? '');
    $parsed = asikko_tickets_parse_code($code);
    if ($parsed === null) {
        asikko_tickets_redirect('invalid');
    }

    $label = sanitize_text_field((string) wp_unslash($_POST['label'] ?? ''));
    $saved = asikko_tickets_saved();
    $previous = $saved[$parsed['id']] ?? [];

    $saved[$parsed['id']] = [
        'label' => $label !== '' ? mb_substr($label, 0, 80) : (string) ($previous['label'] ?? __('Event tickets', 'asikko-tickets')),
        'href'  => $parsed['href'] !== '' ? $parsed['href'] : (string) ($previous['href'] ?? ''),
        'added' => (int) ($previous['added'] ?? time()),
    ];

    update_option(ASIKKO_TICKETS_OPTION, $saved, false);
    asikko_tickets_redirect('saved', $parsed['id']);
}

add_action('admin_post_asikko_tickets_remove', 'asikko_tickets_handle_remove');
function asikko_tickets_handle_remove(): void
{
    if (!current_user_can('manage_options')) {
        wp_die(esc_html__('You are not allowed to do that.', 'asikko-tickets'), 403);
    }

    $id = strtolower(sanitize_text_field((string) wp_unslash($_GET['id'] ?? '')));
    if (!asikko_tickets_is_valid_id($id)) {
        asikko_tickets_redirect('invalid');
    }
    check_admin_referer('asikko_tickets_remove_' . $id);

    $saved = asikko_tickets_saved();
    unset($saved[$id]);
    update_option(ASIKKO_TICKETS_OPTION, $saved, false);
    asikko_tickets_redirect('removed');
}

function asikko_tickets_render_page(): void
{
    if (!current_user_can('manage_options')) {
        return;
    }

    $saved = asikko_tickets_saved();
    $msg = sanitize_key((string) wp_unslash($_GET['msg'] ?? ''));
    $new_id = strtolower(sanitize_text_field((string) wp_unslash($_GET['id'] ?? '')));

    $home = wp_parse_url(home_url());
    $host = strtolower((string) ($home['host'] ?? ''));
    $origin = ($home['scheme'] ?? 'https') . '://' . $host . (isset($home['port']) ? ':' . $home['port'] : '');
    $alt_host = strpos($host, 'www.') === 0 ? substr($host, 4) : 'www.' . $host;
    $alt_origin = ($home['scheme'] ?? 'https') . '://' . $alt_host . (isset($home['port']) ? ':' . $home['port'] : '');

    $messages = [
        'saved'   => [__('Saved. Copy the shortcode below into your page.', 'asikko-tickets'), 'success'],
        'removed' => [__('Removed.', 'asikko-tickets'), 'success'],
        'invalid' => [__("That doesn't look like an Asikko embed code. Copy the full code from your Asikko dashboard and try again.", 'asikko-tickets'), 'error'],
    ];
    ?>
    <div class="wrap">
        <h1><?php esc_html_e('Asikko Tickets', 'asikko-tickets'); ?></h1>

        <?php if (isset($messages[$msg])) : ?>
            <div class="notice notice-<?php echo esc_attr($messages[$msg][1]); ?> is-dismissible">
                <p><?php echo esc_html($messages[$msg][0]); ?></p>
            </div>
        <?php endif; ?>

        <div class="card" style="max-width:800px;">
            <h2><?php esc_html_e('How it works', 'asikko-tickets'); ?></h2>
            <ol>
                <li><?php esc_html_e('In your Asikko organizer dashboard, open the event and go to its Embed page. Add this website and copy the code.', 'asikko-tickets'); ?></li>
                <li><?php esc_html_e('Paste the code below and save. You will get a shortcode.', 'asikko-tickets'); ?></li>
                <li><?php esc_html_e('Add the shortcode to any page. In Elementor, use the Shortcode widget.', 'asikko-tickets'); ?></li>
            </ol>
            <p>
                <?php esc_html_e('Asikko only shows the ticket form on websites you have listed for the event. Make sure this site is listed:', 'asikko-tickets'); ?>
                <code><?php echo esc_html($origin); ?></code>
                <?php esc_html_e('or', 'asikko-tickets'); ?>
                <code><?php echo esc_html($alt_origin); ?></code>
            </p>
        </div>

        <h2><?php esc_html_e('Add an event', 'asikko-tickets'); ?></h2>
        <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>" style="max-width:800px;">
            <input type="hidden" name="action" value="asikko_tickets_save">
            <?php wp_nonce_field('asikko_tickets_save'); ?>
            <table class="form-table" role="presentation">
                <tr>
                    <th scope="row"><label for="asikko-label"><?php esc_html_e('Label', 'asikko-tickets'); ?></label></th>
                    <td>
                        <input id="asikko-label" name="label" type="text" class="regular-text" maxlength="80" placeholder="<?php esc_attr_e('e.g. Lagos Jazz Night', 'asikko-tickets'); ?>">
                        <p class="description"><?php esc_html_e('Only for your reference.', 'asikko-tickets'); ?></p>
                    </td>
                </tr>
                <tr>
                    <th scope="row"><label for="asikko-code"><?php esc_html_e('Code from Asikko', 'asikko-tickets'); ?></label></th>
                    <td>
                        <textarea id="asikko-code" name="embed_code" rows="4" class="large-text code" required placeholder="&lt;div data-asikko-embed=&quot;...&quot;&gt;"></textarea>
                        <p class="description"><?php esc_html_e('Paste the two lines from your Asikko dashboard.', 'asikko-tickets'); ?></p>
                    </td>
                </tr>
            </table>
            <?php submit_button(__('Save and get shortcode', 'asikko-tickets')); ?>
        </form>

        <?php if ($msg === 'saved' && isset($saved[$new_id])) : ?>
            <div class="card" style="max-width:800px;">
                <h2><?php esc_html_e('Your shortcode', 'asikko-tickets'); ?></h2>
                <input type="text" readonly class="large-text code" value="<?php echo esc_attr('[asikko_embed id="' . $new_id . '"]'); ?>" onclick="this.select()">
            </div>
        <?php endif; ?>

        <h2><?php esc_html_e('Your events', 'asikko-tickets'); ?></h2>
        <?php if ($saved === []) : ?>
            <p><?php esc_html_e('No events added yet.', 'asikko-tickets'); ?></p>
        <?php else : ?>
            <table class="widefat striped" style="max-width:1000px;">
                <thead>
                    <tr>
                        <th><?php esc_html_e('Label', 'asikko-tickets'); ?></th>
                        <th><?php esc_html_e('Shortcode', 'asikko-tickets'); ?></th>
                        <th><?php esc_html_e('Actions', 'asikko-tickets'); ?></th>
                    </tr>
                </thead>
                <tbody>
                <?php foreach ($saved as $id => $row) :
                    $remove_url = wp_nonce_url(
                        admin_url('admin-post.php?action=asikko_tickets_remove&id=' . rawurlencode((string) $id)),
                        'asikko_tickets_remove_' . $id
                    );
                    ?>
                    <tr>
                        <td><strong><?php echo esc_html((string) ($row['label'] ?? '')); ?></strong></td>
                        <td>
                            <input type="text" readonly class="large-text code" value="<?php echo esc_attr('[asikko_embed id="' . $id . '"]'); ?>" onclick="this.select()">
                        </td>
                        <td>
                            <a href="<?php echo esc_url($remove_url); ?>" class="submitdelete" onclick="return confirm('<?php echo esc_js(__('Remove this event from the list? Pages that already use its shortcode keep working. To stop tickets showing, turn off the website in Asikko.', 'asikko-tickets')); ?>');"><?php esc_html_e('Remove from list', 'asikko-tickets'); ?></a>
                        </td>
                    </tr>
                <?php endforeach; ?>
                </tbody>
            </table>
        <?php endif; ?>
    </div>
    <?php
}

function asikko_tickets_uninstall(): void
{
    delete_option(ASIKKO_TICKETS_OPTION);
}
register_uninstall_hook(__FILE__, 'asikko_tickets_uninstall');
